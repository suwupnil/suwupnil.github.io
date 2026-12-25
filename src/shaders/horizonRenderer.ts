import {
  HORIZON_GLSL_FRAG,
  HORIZON_GLSL_VERT,
  HORIZON_WGSL,
  type HorizonUniformState,
  type RendererBackend,
  UNIFORM_BUFFER_BYTE_SIZE,
} from './horizonShaders';

export interface HorizonRendererInstance {
  readonly backend: RendererBackend;
  resize: (width: number, height: number, dpr: number) => void;
  render: (state: HorizonUniformState) => void;
  destroy: () => void;
}

function packUniforms(out: Float32Array, state: HorizonUniformState): void {
  out[0] = Math.max(1, Math.round(state.width * state.dpr));
  out[1] = Math.max(1, Math.round(state.height * state.dpr));
  out[2] = state.time;
  out[3] = state.scroll;
  out[4] = state.mouseX;
  out[5] = state.mouseY;
  out[6] = state.intro;
  out[7] = state.flare;
  out[8] = state.dpr;
  out[9] = state.reducedMotion ? 1.0 : 0.0;
  out[10] = 0.0;
  out[11] = 0.0;
}

function createSizedCanvas(container: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.replaceChildren(canvas);
  return canvas;
}

async function tryInitWebGPU(
  container: HTMLElement,
  isDisposed: () => boolean,
  onContextLost: () => void
): Promise<HorizonRendererInstance | null> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
    return null;
  }

  let device: GPUDevice | null = null;
  try {
    const adapter =
      (await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })) ??
      (await navigator.gpu.requestAdapter());
    if (!adapter || isDisposed()) return null;

    device = await adapter.requestDevice();
    if (!device || isDisposed()) {
      device?.destroy();
      return null;
    }

    const format = navigator.gpu.getPreferredCanvasFormat();
    const shaderModule = device.createShaderModule({
      label: 'horizon-wgsl',
      code: HORIZON_WGSL,
    });

    if (typeof shaderModule.getCompilationInfo === 'function') {
      const info = await shaderModule.getCompilationInfo();
      if (isDisposed()) {
        device.destroy();
        return null;
      }
      if (info.messages.some((m) => m.type === 'error')) {
        device.destroy();
        return null;
      }
    }

    const uniformBuffer = device.createBuffer({
      label: 'horizon-uniforms',
      size: UNIFORM_BUFFER_BYTE_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const bindGroupLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [bindGroupLayout],
    });

    const pipeline = device.createRenderPipeline({
      label: 'horizon-pipeline',
      layout: pipelineLayout,
      vertex: {
        module: shaderModule,
        entryPoint: 'vs_main',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_main',
        targets: [{ format }],
      },
      primitive: {
        topology: 'triangle-list',
      },
    });

    const bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: { buffer: uniformBuffer },
        },
      ],
    });

    const canvas = createSizedCanvas(container);
    const context = canvas.getContext('webgpu');
    if (!context) {
      uniformBuffer.destroy();
      device.destroy();
      return null;
    }

    const activeDevice = device;
    let alive = true;
    context.configure({
      device: activeDevice,
      format,
      alphaMode: 'opaque',
    });

    void activeDevice.lost.then((loss) => {
      if (!alive || loss.reason === 'destroyed') return;
      alive = false;
      onContextLost();
    });

    const uniforms = new Float32Array(12);

    return {
      backend: 'webgpu',
      resize(width, height, dpr) {
        if (!alive) return;
        const w = Math.max(1, Math.round(width * dpr));
        const h = Math.max(1, Math.round(height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      },
      render(state) {
        if (!alive || canvas.width < 1 || canvas.height < 1) return;
        try {
          packUniforms(uniforms, state);
          activeDevice.queue.writeBuffer(uniformBuffer, 0, uniforms);

          const tex = context.getCurrentTexture();
          const view = tex.createView();
          const encoder = activeDevice.createCommandEncoder();
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view,
                clearValue: { r: 0.024, g: 0.012, b: 0.027, a: 1.0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          });
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, bindGroup);
          pass.draw(3, 1, 0, 0);
          pass.end();
          activeDevice.queue.submit([encoder.finish()]);
        } catch {
          if (alive) {
            alive = false;
            onContextLost();
          }
        }
      },
      destroy() {
        if (!alive) return;
        alive = false;
        try {
          context.unconfigure();
        } catch {
          // ignore
        }
        try {
          uniformBuffer.destroy();
          activeDevice.destroy();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    try {
      device?.destroy();
    } catch {
      // ignore
    }
    return null;
  }
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function tryInitWebGL2(
  container: HTMLElement,
  onContextLost: () => void
): HorizonRendererInstance | null {
  const canvas = createSizedCanvas(container);
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const vert = compileShader(gl, gl.VERTEX_SHADER, HORIZON_GLSL_VERT);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, HORIZON_GLSL_FRAG);
  if (!vert || !frag) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const uResTimeScroll = gl.getUniformLocation(program, 'u_res_time_scroll');
  const uMouseIntroFlare = gl.getUniformLocation(program, 'u_mouse_intro_flare');
  const uMeta = gl.getUniformLocation(program, 'u_meta');
  const uniforms = new Float32Array(12);
  let alive = true;

  const handleLost = (e: Event) => {
    e.preventDefault();
    if (!alive) return;
    alive = false;
    onContextLost();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);

  return {
    backend: 'webgl2',
    resize(width, height, dpr) {
      if (!alive) return;
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    render(state) {
      if (!alive || canvas.width < 1 || canvas.height < 1) return;
      packUniforms(uniforms, state);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform4f(uResTimeScroll, uniforms[0], uniforms[1], uniforms[2], uniforms[3]);
      gl.uniform4f(uMouseIntroFlare, uniforms[4], uniforms[5], uniforms[6], uniforms[7]);
      gl.uniform4f(uMeta, uniforms[8], uniforms[9], uniforms[10], uniforms[11]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      if (!alive) return;
      alive = false;
      canvas.removeEventListener('webglcontextlost', handleLost);
      try {
        if (vao) gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      } catch {
        // ignore
      }
    },
  };
}

function initCanvas2DFallback(container: HTMLElement): HorizonRendererInstance {
  const canvas = createSizedCanvas(container);
  const ctx = canvas.getContext('2d');
  let cw = 1;
  let ch = 1;
  let cdpr = 1;

  return {
    backend: 'canvas2d',
    resize(width, height, dpr) {
      cw = Math.max(1, width);
      ch = Math.max(1, height);
      cdpr = dpr;
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    render(state) {
      if (!ctx) return;
      const easedIntro = 1 - Math.pow(1 - Math.max(0, Math.min(1, state.intro)), 3);
      const horizonY = (0.5 - Math.max(0, state.scroll) * 0.86) * ch;
      const solarTop = (0.5 + (-0.05 - 0.5) * easedIntro) * ch;
      const solarBottom = ch * 0.5 + (horizonY - ch * 0.5) * easedIntro;

      // Obsidian void base
      ctx.fillStyle = '#060307';
      ctx.fillRect(0, 0, cw, ch);

      // Soft orchid nebula bloom
      const neb = ctx.createRadialGradient(
        cw * 0.72,
        horizonY + ch * 0.28,
        10,
        cw * 0.72,
        horizonY + ch * 0.28,
        Math.max(cw, ch) * 0.45
      );
      neb.addColorStop(0, 'rgba(201, 81, 134, 0.36)');
      neb.addColorStop(0.5, 'rgba(90, 23, 62, 0.22)');
      neb.addColorStop(1, 'rgba(6, 3, 7, 0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, cw, ch);

      // Upper solar paper
      if (solarBottom > solarTop + 1 && easedIntro > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, solarTop, cw, solarBottom - solarTop);
        ctx.clip();

        const sol = ctx.createLinearGradient(0, 0, cw, Math.max(horizonY, 1));
        sol.addColorStop(0, '#e57428');
        sol.addColorStop(0.42, '#f29945');
        sol.addColorStop(1, '#f8c47b');
        ctx.fillStyle = sol;
        ctx.fillRect(0, 0, cw, Math.max(horizonY, 1));

        // Stylized Saturn + tilted ring
        const px = cw * 0.22 + (state.mouseX - 0.5) * -14;
        const py = ch * 0.24 - Math.max(0, state.scroll) * ch * 0.86 + (state.mouseY - 0.5) * -10;
        const r = Math.min(cw, ch) * 0.14;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-0.28);

        ctx.fillStyle = '#090508';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        const planetGrad = ctx.createRadialGradient(-r * 0.55, r * 0.25, r * 0.08, 0, 0, r * 1.15);
        planetGrad.addColorStop(0, '#f8c47b');
        planetGrad.addColorStop(0.48, '#973057');
        planetGrad.addColorStop(0.82, '#090508');
        ctx.fillStyle = planetGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(9, 5, 8, 0.82)';
        ctx.lineWidth = r * 0.24;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.95, r * 0.44, 0, -0.1, Math.PI + 0.1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(248, 196, 123, 0.55)';
        ctx.lineWidth = r * 0.09;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.85, r * 0.4, 0, 0.15, Math.PI - 0.35);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }

      // Horizon seam glow
      const seamY = ch * 0.5 + (horizonY - ch * 0.5) * easedIntro;
      if (seamY > -40 && seamY < ch + 40) {
        const seamGrad = ctx.createLinearGradient(0, seamY - 18, 0, seamY + 18);
        seamGrad.addColorStop(0, 'rgba(242, 153, 69, 0)');
        seamGrad.addColorStop(0.5, `rgba(255, 224, 172, ${Math.min(1, 0.72 + state.flare * 0.25)})`);
        seamGrad.addColorStop(1, 'rgba(242, 153, 69, 0)');
        ctx.fillStyle = seamGrad;
        ctx.fillRect(0, seamY - 18, cw, 36);
      }

      // Amber star flare on right lower horizon
      const fx = cw * 0.7;
      const fy = horizonY + ch * 0.3;
      const fl = (1 + state.flare * 0.9) * Math.max(0.2, 1 - state.scroll * 0.7);
      const flareGrad = ctx.createRadialGradient(fx, fy, 1, fx, fy, 70 * fl);
      flareGrad.addColorStop(0, 'rgba(255, 240, 210, 0.95)');
      flareGrad.addColorStop(0.25, 'rgba(242, 153, 69, 0.45)');
      flareGrad.addColorStop(1, 'rgba(242, 153, 69, 0)');
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(fx, fy, 70 * fl, 0, Math.PI * 2);
      ctx.fill();

      void cdpr;
    },
    destroy() {
      canvas.remove();
    },
  };
}

export async function mountHorizonRenderer(
  container: HTMLElement,
  onBackendChange?: (backend: RendererBackend) => void,
  isDisposed: () => boolean = () => false
): Promise<HorizonRendererInstance> {
  let current: HorizonRendererInstance | null = null;

  const fallbackFromLost = () => {
    if (isDisposed()) return;
    current?.destroy();
    const gl = tryInitWebGL2(container, () => {
      if (isDisposed()) return;
      current?.destroy();
      current = initCanvas2DFallback(container);
      onBackendChange?.('canvas2d');
    });
    current = gl ?? initCanvas2DFallback(container);
    onBackendChange?.(current.backend);
  };

  const gpu = await tryInitWebGPU(container, isDisposed, fallbackFromLost);
  if (isDisposed()) {
    gpu?.destroy();
    return {
      backend: 'canvas2d',
      resize() {},
      render() {},
      destroy() {},
    };
  }

  if (gpu) {
    current = gpu;
    onBackendChange?.('webgpu');
    return gpu;
  }

  const gl = tryInitWebGL2(container, () => {
    if (isDisposed()) return;
    current?.destroy();
    current = initCanvas2DFallback(container);
    onBackendChange?.('canvas2d');
  });

  if (gl) {
    current = gl;
    onBackendChange?.('webgl2');
    return gl;
  }

  const c2d = initCanvas2DFallback(container);
  current = c2d;
  onBackendChange?.('canvas2d');
  return c2d;
}

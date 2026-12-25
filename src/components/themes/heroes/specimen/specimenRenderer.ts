import {
  SPECIMEN_GLSL_FRAG,
  SPECIMEN_GLSL_VERT,
  SPECIMEN_UNIFORM_BYTE_SIZE,
  SPECIMEN_UNIFORM_FLOATS,
  SPECIMEN_WGSL,
  getBeetleMetrics,
  packSpecimenUniforms,
  type SpecimenBackend,
  type SpecimenUniformState,
} from './specimenShaders';

export interface SpecimenRendererInstance {
  readonly backend: SpecimenBackend;
  resize: (width: number, height: number, dpr: number) => void;
  render: (state: SpecimenUniformState) => void;
  destroy: () => void;
}

function createSizedCanvas(container: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.setAttribute('aria-hidden', 'true');
  container.replaceChildren(canvas);
  return canvas;
}

async function tryInitWebGPU(
  container: HTMLElement,
  isDisposed: () => boolean,
  onContextLost: () => void
): Promise<SpecimenRendererInstance | null> {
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
      label: 'specimen-wgsl',
      code: SPECIMEN_WGSL,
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
      label: 'specimen-uniforms',
      size: SPECIMEN_UNIFORM_BYTE_SIZE,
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

    const pipeline = device.createRenderPipeline({
      label: 'specimen-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      vertex: { module: shaderModule, entryPoint: 'vs_main' },
      fragment: { module: shaderModule, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });

    const bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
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
    context.configure({ device: activeDevice, format, alphaMode: 'opaque' });

    void activeDevice.lost.then((loss) => {
      if (!alive || loss.reason === 'destroyed') return;
      alive = false;
      onContextLost();
    });

    const uniforms = new Float32Array(SPECIMEN_UNIFORM_FLOATS);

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
          packSpecimenUniforms(uniforms, state);
          activeDevice.queue.writeBuffer(uniformBuffer, 0, uniforms);

          const tex = context.getCurrentTexture();
          const view = tex.createView();
          const encoder = activeDevice.createCommandEncoder();
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view,
                clearValue: { r: 0.02, g: 0.008, b: 0.016, a: 1.0 },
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
    device?.destroy();
    return null;
  }
}

function tryInitWebGL2(
  container: HTMLElement,
  onContextLost: () => void
): SpecimenRendererInstance | null {
  try {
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

    const compile = (type: number, source: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, SPECIMEN_GLSL_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, SPECIMEN_GLSL_FRAG);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }

    const vao = gl.createVertexArray();
    gl.useProgram(program);
    const locRes = gl.getUniformLocation(program, 'uRes');
    const locPointer = gl.getUniformLocation(program, 'uPointer');
    const locLens = gl.getUniformLocation(program, 'uLens');
    const locState = gl.getUniformLocation(program, 'uState');
    const locDorsal = gl.getUniformLocation(program, 'uDorsal');
    const locExtra = gl.getUniformLocation(program, 'uExtra');

    let alive = true;
    const handleLost = (e: Event) => {
      e.preventDefault();
      if (!alive) return;
      alive = false;
      onContextLost();
    };
    canvas.addEventListener('webglcontextlost', handleLost, false);

    const uniforms = new Float32Array(SPECIMEN_UNIFORM_FLOATS);

    return {
      backend: 'webgl2',
      resize(width, height, dpr) {
        if (!alive) return;
        const w = Math.max(1, Math.round(width * dpr));
        const h = Math.max(1, Math.round(height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
      },
      render(state) {
        if (!alive || canvas.width < 1 || canvas.height < 1) return;
        packSpecimenUniforms(uniforms, state);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.uniform4f(locRes, uniforms[0], uniforms[1], uniforms[2], uniforms[3]);
        gl.uniform4f(locPointer, uniforms[4], uniforms[5], uniforms[6], uniforms[7]);
        gl.uniform4f(locLens, uniforms[8], uniforms[9], uniforms[10], uniforms[11]);
        gl.uniform4f(locState, uniforms[12], uniforms[13], uniforms[14], uniforms[15]);
        gl.uniform4f(locDorsal, uniforms[16], uniforms[17], uniforms[18], uniforms[19]);
        gl.uniform4f(locExtra, uniforms[20], uniforms[21], uniforms[22], uniforms[23]);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy() {
        if (!alive) return;
        alive = false;
        canvas.removeEventListener('webglcontextlost', handleLost);
        if (vao) gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      },
    };
  } catch {
    return null;
  }
}

/**
 * Rich Canvas2D fallback: renders porous duotone carapace, dorsal beetle slide,
 * dusty-rose pigment splatter, and clipped circular magnifying glass loupe.
 */
function initCanvas2DFallback(container: HTMLElement): SpecimenRendererInstance {
  const canvas = createSizedCanvas(container);
  const ctx = canvas.getContext('2d');
  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d');
  let bakedKey = '';
  let alive = true;

  const bakePlate = (w: number, h: number, dpr: number, s: SpecimenUniformState) => {
    if (!offCtx) return;
    offscreen.width = Math.max(1, Math.round(w * dpr));
    offscreen.height = Math.max(1, Math.round(h * dpr));
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    offCtx.fillStyle = '#050204';
    offCtx.fillRect(0, 0, w, h);

    // Subtle rose ambient spot
    const bgGlow = offCtx.createRadialGradient(w * 0.5, h * 0.78, 10, w * 0.5, h * 0.78, Math.max(w, h) * 0.45);
    bgGlow.addColorStop(0, 'rgba(130, 36, 62, 0.28)');
    bgGlow.addColorStop(1, 'rgba(5, 2, 4, 0)');
    offCtx.fillStyle = bgGlow;
    offCtx.fillRect(0, 0, w, h);

    // Deterministic rose pigment splatter
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    offCtx.fillStyle = 'rgba(195, 78, 102, 0.36)';
    for (let i = 0; i < 180; i++) {
      const rx = rand() * w;
      const ry = rand() * h;
      const rr = rand() * 2.2 + 0.5;
      offCtx.beginPath();
      offCtx.arc(rx, ry, rr, 0, Math.PI * 2);
      offCtx.fill();
    }

    // Dorsal plate grid + beetle
    if (s.dorsalW > 0.01 && s.dorsalH > 0.01) {
      const dx = s.dorsalX * w;
      const dy = s.dorsalY * h;
      const dw = s.dorsalW * w;
      const dh = s.dorsalH * h;
      offCtx.save();
      offCtx.fillStyle = '#0d060a';
      offCtx.fillRect(dx, dy, dw, dh);
      offCtx.strokeStyle = 'rgba(182, 88, 108, 0.24)';
      offCtx.lineWidth = 0.7;
      for (let i = 1; i < 10; i++) {
        offCtx.beginPath();
        offCtx.moveTo(dx + (dw * i) / 10, dy);
        offCtx.lineTo(dx + (dw * i) / 10, dy + dh);
        offCtx.stroke();
      }
      for (let j = 1; j < 8; j++) {
        offCtx.beginPath();
        offCtx.moveTo(dx, dy + (dh * j) / 8);
        offCtx.lineTo(dx + dw, dy + (dh * j) / 8);
        offCtx.stroke();
      }
      const dGrad = offCtx.createLinearGradient(dx + dw * 0.2, dy + dh * 0.5, dx + dw * 0.85, dy + dh * 0.5);
      dGrad.addColorStop(0, '#e86868');
      dGrad.addColorStop(0.55, '#9d3e58');
      dGrad.addColorStop(1, '#3a1b42');
      offCtx.fillStyle = dGrad;
      offCtx.beginPath();
      offCtx.ellipse(dx + dw * 0.52, dy + dh * 0.5, dw * 0.34, dh * 0.32, 0, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.restore();
    }

    // Macro beetle head & porous pronotum dome
    const m = getBeetleMetrics(w, h, 0);
    const { cx, cy, unit } = m;
    const pGrad = offCtx.createRadialGradient(cx - unit * 0.14, cy - unit * 0.32, unit * 0.08, cx, cy, unit * 0.72);
    pGrad.addColorStop(0, '#f5b1be');
    pGrad.addColorStop(0.35, '#cb5970');
    pGrad.addColorStop(0.75, '#6a2648');
    pGrad.addColorStop(1, '#281448');

    offCtx.fillStyle = pGrad;
    offCtx.beginPath();
    offCtx.ellipse(cx, cy - unit * 0.02, unit * 0.65, unit * 0.61, 0, Math.PI, Math.PI * 2);
    offCtx.lineTo(cx + unit * 0.65, h);
    offCtx.lineTo(cx - unit * 0.65, h);
    offCtx.closePath();
    offCtx.fill();

    // Dark Voronoi-like pores around outer flange
    offCtx.fillStyle = '#180a26';
    for (let ring = 0; ring < 3; ring++) {
      const count = 14 + ring * 6;
      const rx = unit * (0.43 + ring * 0.085);
      const ry = unit * (0.40 + ring * 0.08);
      for (let k = 0; k < count; k++) {
        const ang = Math.PI + ((k + 0.5) / count) * Math.PI;
        const px = cx + Math.cos(ang) * rx;
        const py = cy - unit * 0.02 + Math.sin(ang) * ry;
        offCtx.beginPath();
        offCtx.ellipse(px, py, unit * (0.022 + ring * 0.008), unit * (0.017 + ring * 0.006), ang, 0, Math.PI * 2);
        offCtx.fill();
      }
    }

    // Compound eyes
    for (const dir of [-1, 1]) {
      const ex = cx + dir * unit * 0.155;
      const ey = cy - unit * 0.422;
      offCtx.save();
      offCtx.translate(ex, ey);
      offCtx.rotate(dir * -0.24);
      offCtx.fillStyle = '#1c0e32';
      offCtx.beginPath();
      offCtx.ellipse(0, 0, unit * 0.09, unit * 0.14, 0, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.strokeStyle = 'rgba(245, 177, 190, 0.5)';
      offCtx.lineWidth = 1.5;
      offCtx.stroke();
      offCtx.restore();

      // Antennae
      offCtx.strokeStyle = '#d4637a';
      offCtx.lineWidth = unit * 0.045;
      offCtx.lineCap = 'round';
      offCtx.beginPath();
      offCtx.moveTo(cx + dir * unit * 0.08, cy - unit * 0.52);
      offCtx.quadraticCurveTo(cx + dir * unit * 0.42, cy - unit * 0.72, cx + dir * unit * 0.68, cy - unit * 0.92);
      offCtx.stroke();
    }
  };

  return {
    backend: 'canvas2d',
    resize(width, height, dpr) {
      if (!alive) return;
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        bakedKey = '';
      }
    },
    render(state) {
      if (!alive || !ctx) return;
      const { width: w, height: h, dpr } = state;
      const key = `${Math.round(w)}x${Math.round(h)}@${dpr.toFixed(2)}:${state.dorsalX.toFixed(2)}:${state.dorsalY.toFixed(2)}`;
      if (key !== bakedKey) {
        bakePlate(w, h, dpr, state);
        bakedKey = key;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(offscreen, 0, 0, w, h);

      // Clipped circular magnifying loupe
      if (state.loupeAlpha > 0.01 && state.loupeRadiusPx > 4) {
        const lx = state.loupeX * w;
        const ly = state.loupeY * h;
        const r = state.loupeRadiusPx;
        ctx.save();
        ctx.globalAlpha = state.loupeAlpha;
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(lx, ly);
        ctx.scale(state.zoom, state.zoom);
        ctx.drawImage(offscreen, -lx, -ly, w, h);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = state.loupeAlpha;
        ctx.strokeStyle = 'rgba(245, 177, 190, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(143, 230, 236, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(lx, ly, r - 2, -Math.PI * 0.9, -Math.PI * 0.3);
        ctx.stroke();
        ctx.restore();
      }
    },
    destroy() {
      alive = false;
    },
  };
}

export async function createSpecimenRenderer(
  container: HTMLElement,
  isDisposed: () => boolean,
  onBackendReady: (backend: SpecimenBackend) => void
): Promise<SpecimenRendererInstance | null> {
  let active: SpecimenRendererInstance | null = null;

  const fallbackToCanvas2D = () => {
    if (isDisposed()) return;
    active?.destroy();
    const c2d = initCanvas2DFallback(container);
    active = c2d;
    onBackendReady('canvas2d');
  };

  const fallbackToWebGL2 = () => {
    if (isDisposed()) return;
    active?.destroy();
    const gl2 = tryInitWebGL2(container, fallbackToCanvas2D);
    if (gl2) {
      active = gl2;
      onBackendReady('webgl2');
      return;
    }
    fallbackToCanvas2D();
  };

  const gpu = await tryInitWebGPU(container, isDisposed, fallbackToWebGL2);
  if (isDisposed()) {
    gpu?.destroy();
    return null;
  }
  if (gpu) {
    active = gpu;
    onBackendReady('webgpu');
    return gpu;
  }

  const gl2 = tryInitWebGL2(container, fallbackToCanvas2D);
  if (gl2) {
    active = gl2;
    onBackendReady('webgl2');
    return gl2;
  }

  const c2d = initCanvas2DFallback(container);
  active = c2d;
  onBackendReady('canvas2d');
  return c2d;
}

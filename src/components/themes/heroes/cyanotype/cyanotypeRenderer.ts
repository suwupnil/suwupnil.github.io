import type { RendererBackend } from '../types';
import { CyanotypeCanvas2DEngine, type CyanotypeFrameState } from './cyanotypeCanvas2d';
import {
  CYANOTYPE_EXPOSE_FRAG_GLSL,
  CYANOTYPE_MAIN_FRAG_GLSL,
  CYANOTYPE_UNIFORM_FLOATS,
  CYANOTYPE_VERT_GLSL,
  CYANOTYPE_WGSL_EXPOSE,
  CYANOTYPE_WGSL_MAIN,
} from './cyanotypeShaders';

export interface CyanotypeEngineCallbacks {
  onBackendChange?: (backend: RendererBackend) => void;
  onTick?: (state: CyanotypeTickInfo) => void;
}

export interface CyanotypeTickInfo {
  lensX: number;
  lensY: number;
  lensPxX: number;
  lensPxY: number;
  lensAlpha: number;
  ptrPxX: number;
  ptrPxY: number;
  width: number;
  height: number;
  isMobile: boolean;
}

export interface CyanotypeExternalInput {
  ptrX: number;
  ptrY: number;
  ptrActive: boolean;
  ptrSpeed: number;
  hoveringInteractive: boolean;
  jaduActive: boolean;
}

interface BackendDriver {
  backend: RendererBackend;
  render: (state: CyanotypeFrameState, uniforms: Float32Array, needsClear: boolean) => void;
  dispose: () => void;
}

const DPR_CAP = 1.75;

function createUniformArray(): Float32Array {
  return new Float32Array(CYANOTYPE_UNIFORM_FLOATS);
}

function fillUniforms(out: Float32Array, s: CyanotypeFrameState) {
  out[0] = s.width * s.dpr;
  out[1] = s.height * s.dpr;
  out[2] = s.time;
  out[3] = s.dt;

  out[4] = s.ptrX;
  out[5] = s.ptrY;
  out[6] = s.prevPtrX;
  out[7] = s.prevPtrY;

  out[8] = s.lensX;
  out[9] = s.lensY;
  out[10] = s.lensAlpha;
  out[11] = 0;

  out[12] = s.strobeStrength;
  out[13] = s.strobeAge;
  out[14] = s.strobeX;
  out[15] = s.strobeY;

  out[16] = s.scrollNorm;
  out[17] = s.isMobile ? 1 : 0;
  out[18] = s.reducedMotion ? 1 : 0;
  out[19] = s.jaduStrength;

  out[20] = 1;
  out[21] = s.ptrActive ? 1 : 0;
  out[22] = s.stampUv ? 1 : 0;
  out[23] = 0;
}

async function initWebGPUBackend(
  canvas: HTMLCanvasElement,
  onLost: () => void
): Promise<BackendDriver | null> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
    return null;
  }

  let adapter: GPUAdapter | null = null;
  let device: GPUDevice | null = null;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    device = await adapter.requestDevice();
  } catch {
    return null;
  }

  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    device.destroy();
    return null;
  }

  let disposed = false;
  device.lost.then(() => {
    if (!disposed) onLost();
  });

  let uniformBuf: GPUBuffer;
  let sampler: GPUSampler;
  let exposeBGL: GPUBindGroupLayout;
  let mainBGL: GPUBindGroupLayout;
  let exposePipeline: GPURenderPipeline;
  let mainPipeline: GPURenderPipeline;

  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: 'opaque' });

    const exposeMod = device.createShaderModule({ code: CYANOTYPE_WGSL_EXPOSE });
    const mainMod = device.createShaderModule({ code: CYANOTYPE_WGSL_MAIN });

    // Validate shader compilation cleanly before using pipelines
    const [exposeInfo, mainInfo] = await Promise.all([
      exposeMod.getCompilationInfo(),
      mainMod.getCompilationInfo(),
    ]);
    const hasError =
      exposeInfo.messages.some((m) => m.type === 'error') ||
      mainInfo.messages.some((m) => m.type === 'error');
    if (hasError) {
      device.destroy();
      return null;
    }

    uniformBuf = device.createBuffer({
      size: CYANOTYPE_UNIFORM_FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    exposeBGL = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ],
    });

    mainBGL = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ],
    });

    exposePipeline = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [exposeBGL] }),
      vertex: { module: exposeMod, entryPoint: 'vs_main' },
      fragment: { module: exposeMod, entryPoint: 'fs_main', targets: [{ format: 'rgba8unorm' }] },
      primitive: { topology: 'triangle-list' },
    });

    mainPipeline = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [mainBGL] }),
      vertex: { module: mainMod, entryPoint: 'vs_main' },
      fragment: { module: mainMod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
  } catch {
    device.destroy();
    return null;
  }

  if (disposed) {
    device.destroy();
    return null;
  }

  let texA: GPUTexture | null = null;
  let texB: GPUTexture | null = null;
  let viewA: GPUTextureView | null = null;
  let viewB: GPUTextureView | null = null;
  let exposeBG: [GPUBindGroup, GPUBindGroup] | null = null;
  let mainBG: [GPUBindGroup, GPUBindGroup] | null = null;
  let texW = 0;
  let texH = 0;
  let ping = 0;
  let mustClearTargets = true;

  const ensureTargets = (fullW: number, fullH: number) => {
    const hw = Math.max(2, Math.round(fullW * 0.5));
    const hh = Math.max(2, Math.round(fullH * 0.5));
    if (texA && texB && texW === hw && texH === hh) return;

    texA?.destroy();
    texB?.destroy();

    const desc: GPUTextureDescriptor = {
      size: [hw, hh, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    };
    texA = device!.createTexture(desc);
    texB = device!.createTexture(desc);
    viewA = texA.createView();
    viewB = texB.createView();

    exposeBG = [
      device!.createBindGroup({
        layout: exposeBGL,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: viewA },
          { binding: 2, resource: sampler },
        ],
      }),
      device!.createBindGroup({
        layout: exposeBGL,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: viewB },
          { binding: 2, resource: sampler },
        ],
      }),
    ];

    mainBG = [
      device!.createBindGroup({
        layout: mainBGL,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: viewB },
          { binding: 2, resource: sampler },
        ],
      }),
      device!.createBindGroup({
        layout: mainBGL,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: viewA },
          { binding: 2, resource: sampler },
        ],
      }),
    ];

    texW = hw;
    texH = hh;
    ping = 0;
    mustClearTargets = true;
  };

  return {
    backend: 'webgpu',
    render(state, uniforms, needsClear) {
      if (disposed || !device) return;
      const fullW = Math.max(2, Math.round(state.width * state.dpr));
      const fullH = Math.max(2, Math.round(state.height * state.dpr));
      if (canvas.width !== fullW || canvas.height !== fullH) {
        canvas.width = fullW;
        canvas.height = fullH;
      }
      ensureTargets(fullW, fullH);
      if (!viewA || !viewB || !exposeBG || !mainBG) return;

      device.queue.writeBuffer(uniformBuf, 0, uniforms.buffer, uniforms.byteOffset, uniforms.byteLength);

      const encoder = device.createCommandEncoder();

      if (mustClearTargets || needsClear) {
        const clearA = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: viewA,
              clearValue: { r: 0, g: 0, b: 0, a: 1 },
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        });
        clearA.end();
        const clearB = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: viewB,
              clearValue: { r: 0, g: 0, b: 0, a: 1 },
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        });
        clearB.end();
        mustClearTargets = false;
      }

      // Pass 1: update ping-pong UV exposure persistence buffer
      const dstView = ping === 0 ? viewB : viewA;
      const exposePass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: dstView,
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      exposePass.setPipeline(exposePipeline);
      exposePass.setBindGroup(0, exposeBG[ping]);
      exposePass.draw(3);
      exposePass.end();

      // Pass 2: composite cyanotype cross + stipple + optical drafting loupe
      const screenView = ctx.getCurrentTexture().createView();
      const mainPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: screenView,
            clearValue: { r: 0.067, g: 0.075, b: 0.082, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      mainPass.setPipeline(mainPipeline);
      mainPass.setBindGroup(0, mainBG[ping]);
      mainPass.draw(3);
      mainPass.end();

      device.queue.submit([encoder.finish()]);
      ping = 1 - ping;
    },
    dispose() {
      disposed = true;
      texA?.destroy();
      texB?.destroy();
      uniformBuf.destroy();
      ctx.unconfigure();
      device?.destroy();
      device = null;
    },
  };
}

function compileGLShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function linkGLProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string
): WebGLProgram | null {
  const vs = compileGLShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileGLShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function initWebGL2Backend(
  canvas: HTMLCanvasElement,
  onLost: () => void
): BackendDriver | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const exposeProg = linkGLProgram(gl, CYANOTYPE_VERT_GLSL, CYANOTYPE_EXPOSE_FRAG_GLSL);
  const mainProg = linkGLProgram(gl, CYANOTYPE_VERT_GLSL, CYANOTYPE_MAIN_FRAG_GLSL);
  if (!exposeProg || !mainProg) {
    if (exposeProg) gl.deleteProgram(exposeProg);
    if (mainProg) gl.deleteProgram(mainProg);
    return null;
  }

  let disposed = false;
  const handleLost = (e: Event) => {
    e.preventDefault();
    if (!disposed) onLost();
  };
  canvas.addEventListener('webglcontextlost', handleLost);

  const vao = gl.createVertexArray();
  const makeTarget = (w: number, h: number) => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo };
  };

  let targetA: { tex: WebGLTexture; fbo: WebGLFramebuffer } | null = null;
  let targetB: { tex: WebGLTexture; fbo: WebGLFramebuffer } | null = null;
  let texW = 0;
  let texH = 0;
  let ping = 0;

  const exposeLocs = {
    u0: gl.getUniformLocation(exposeProg, 'u0'),
    u1: gl.getUniformLocation(exposeProg, 'u1'),
    u2: gl.getUniformLocation(exposeProg, 'u2'),
    u3: gl.getUniformLocation(exposeProg, 'u3'),
    u4: gl.getUniformLocation(exposeProg, 'u4'),
    u5: gl.getUniformLocation(exposeProg, 'u5'),
    tex: gl.getUniformLocation(exposeProg, 'uPrevTex'),
  };

  const mainLocs = {
    u0: gl.getUniformLocation(mainProg, 'u0'),
    u1: gl.getUniformLocation(mainProg, 'u1'),
    u2: gl.getUniformLocation(mainProg, 'u2'),
    u3: gl.getUniformLocation(mainProg, 'u3'),
    u4: gl.getUniformLocation(mainProg, 'u4'),
    u5: gl.getUniformLocation(mainProg, 'u5'),
    tex: gl.getUniformLocation(mainProg, 'uExposeTex'),
  };

  const uploadUniforms = (
    locs: typeof exposeLocs,
    u: Float32Array
  ) => {
    gl.uniform4f(locs.u0, u[0], u[1], u[2], u[3]);
    gl.uniform4f(locs.u1, u[4], u[5], u[6], u[7]);
    gl.uniform4f(locs.u2, u[8], u[9], u[10], u[11]);
    gl.uniform4f(locs.u3, u[12], u[13], u[14], u[15]);
    gl.uniform4f(locs.u4, u[16], u[17], u[18], u[19]);
    gl.uniform4f(locs.u5, u[20], u[21], u[22], u[23]);
  };

  const ensureTargets = (fullW: number, fullH: number, needsClear: boolean) => {
    const hw = Math.max(2, Math.round(fullW * 0.5));
    const hh = Math.max(2, Math.round(fullH * 0.5));
    if (!targetA || !targetB || texW !== hw || texH !== hh) {
      if (targetA) {
        gl.deleteTexture(targetA.tex);
        gl.deleteFramebuffer(targetA.fbo);
      }
      if (targetB) {
        gl.deleteTexture(targetB.tex);
        gl.deleteFramebuffer(targetB.fbo);
      }
      targetA = makeTarget(hw, hh);
      targetB = makeTarget(hw, hh);
      texW = hw;
      texH = hh;
      ping = 0;
    } else if (needsClear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetA.fbo);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetB.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  };

  return {
    backend: 'webgl2',
    render(state, uniforms, needsClear) {
      if (disposed || gl.isContextLost()) return;
      const fullW = Math.max(2, Math.round(state.width * state.dpr));
      const fullH = Math.max(2, Math.round(state.height * state.dpr));
      if (canvas.width !== fullW || canvas.height !== fullH) {
        canvas.width = fullW;
        canvas.height = fullH;
      }
      ensureTargets(fullW, fullH, needsClear);
      if (!targetA || !targetB) return;

      const src = ping === 0 ? targetA : targetB;
      const dst = ping === 0 ? targetB : targetA;

      gl.bindVertexArray(vao);

      // Pass 1: update exposure ping-pong buffer
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, texW, texH);
      gl.useProgram(exposeProg);
      uploadUniforms(exposeLocs, uniforms);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(exposeLocs.tex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 2: render cyanotype cross & optical drafting loupe
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, fullW, fullH);
      gl.useProgram(mainProg);
      uploadUniforms(mainLocs, uniforms);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dst.tex);
      gl.uniform1i(mainLocs.tex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      ping = 1 - ping;
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('webglcontextlost', handleLost);
      if (targetA) {
        gl.deleteTexture(targetA.tex);
        gl.deleteFramebuffer(targetA.fbo);
      }
      if (targetB) {
        gl.deleteTexture(targetB.tex);
        gl.deleteFramebuffer(targetB.fbo);
      }
      if (vao) gl.deleteVertexArray(vao);
      gl.deleteProgram(exposeProg);
      gl.deleteProgram(mainProg);
    },
  };
}

function initCanvas2DBackend(canvas: HTMLCanvasElement): BackendDriver {
  const engine = new CyanotypeCanvas2DEngine(canvas);
  return {
    backend: 'canvas2d',
    render(state) {
      engine.render(state);
    },
    dispose() {
      engine.dispose();
    },
  };
}

export class CyanotypeController {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private callbacks: CyanotypeEngineCallbacks;
  private driver: BackendDriver | null = null;
  private uniforms = createUniformArray();
  private rafId = 0;
  private destroyed = false;
  private paused = false;
  private reducedMotion = false;
  private needsClear = true;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private isMobile = false;

  private lastTime = 0;
  private elapsed = 0;
  private prevPtrX = 0.5;
  private prevPtrY = 0.5;
  private lensX = 0.47;
  private lensY = 0.27;
  private lensAlpha = 0;
  private idleTimer = 0;
  private hasMoved = false;

  private strobeStrength = 0;
  private strobeAge = 0;
  private strobeX = 0.5;
  private strobeY = 0.48;
  private jaduStrength = 0;

  private input: CyanotypeExternalInput = {
    ptrX: 0.47,
    ptrY: 0.27,
    ptrActive: false,
    ptrSpeed: 0,
    hoveringInteractive: false,
    jaduActive: false,
  };

  private resizeObserver: ResizeObserver | null = null;
  private motionMQ: MediaQueryList | null = null;

  constructor(container: HTMLElement, callbacks: CyanotypeEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cyanotype-gpu-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.container.appendChild(this.canvas);

    this.motionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionMQ.matches;

    this.measure();
    this.bindEvents();
    void this.boot();
  }

  private measure() {
    const r = this.container.getBoundingClientRect();
    this.width = Math.max(1, r.width || window.innerWidth);
    this.height = Math.max(1, r.height || window.innerHeight);
    this.dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    this.isMobile = this.width <= 768 || window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  private bindEvents() {
    this.resizeObserver = new ResizeObserver(() => {
      this.measure();
      if (this.reducedMotion) this.renderSingleFrame(0.016, false);
    });
    this.resizeObserver.observe(this.container);

    document.addEventListener('visibilitychange', this.onVisibility);
    this.motionMQ?.addEventListener('change', this.onMotionChange);
  }

  private onVisibility = () => {
    this.paused = document.hidden;
    if (!this.paused && !this.destroyed && !this.reducedMotion) {
      this.lastTime = performance.now();
      this.scheduleNext();
    } else if (this.paused && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  };

  private onMotionChange = (e: MediaQueryListEvent) => {
    this.reducedMotion = e.matches;
    if (this.reducedMotion) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.renderSingleFrame(0.016, false);
    } else if (!this.paused && !this.destroyed) {
      this.lastTime = performance.now();
      this.scheduleNext();
    }
  };

  private replaceCanvas(): HTMLCanvasElement {
    const next = document.createElement('canvas');
    next.className = 'cyanotype-gpu-canvas';
    next.setAttribute('aria-hidden', 'true');
    this.canvas.replaceWith(next);
    this.canvas = next;
    return next;
  }

  private async boot() {
    const fallbackToNext = (from: RendererBackend) => {
      if (this.destroyed) return;
      this.driver?.dispose();
      this.driver = null;
      const fresh = this.replaceCanvas();
      if (from === 'webgpu') {
        const glDriver = initWebGL2Backend(fresh, () => fallbackToNext('webgl2'));
        if (glDriver) {
          this.driver = glDriver;
          this.needsClear = true;
          this.callbacks.onBackendChange?.('webgl2');
          return;
        }
      }
      const c2d = initCanvas2DBackend(fresh);
      this.driver = c2d;
      this.needsClear = true;
      this.callbacks.onBackendChange?.('canvas2d');
    };

    const gpuDriver = await initWebGPUBackend(this.canvas, () => fallbackToNext('webgpu'));
    if (this.destroyed) {
      gpuDriver?.dispose();
      return;
    }
    if (gpuDriver) {
      this.driver = gpuDriver;
    } else {
      const glCanvas = this.replaceCanvas();
      const glDriver = initWebGL2Backend(glCanvas, () => fallbackToNext('webgl2'));
      if (glDriver) {
        this.driver = glDriver;
      } else {
        const c2dCanvas = this.replaceCanvas();
        this.driver = initCanvas2DBackend(c2dCanvas);
      }
    }

    this.callbacks.onBackendChange?.(this.driver.backend);
    this.lastTime = performance.now();
    this.renderSingleFrame(0.016, false);

    if (!this.reducedMotion && !this.paused) {
      this.scheduleNext();
    }
  }

  public updateInput(next: Partial<CyanotypeExternalInput>) {
    if (next.ptrX !== undefined && next.ptrY !== undefined) {
      if (Math.hypot(next.ptrX - this.input.ptrX, next.ptrY - this.input.ptrY) > 0.0004) {
        this.idleTimer = 0;
        this.hasMoved = true;
      }
      this.input.ptrX = next.ptrX;
      this.input.ptrY = next.ptrY;
    }
    if (next.ptrActive !== undefined) this.input.ptrActive = next.ptrActive;
    if (next.ptrSpeed !== undefined) this.input.ptrSpeed = next.ptrSpeed;
    if (next.hoveringInteractive !== undefined) {
      this.input.hoveringInteractive = next.hoveringInteractive;
    }
    if (next.jaduActive !== undefined) this.input.jaduActive = next.jaduActive;
  }

  public triggerStrobe(nx = 0.5, ny = 0.48) {
    this.strobeX = Math.max(0, Math.min(1, nx));
    this.strobeY = Math.max(0, Math.min(1, ny));
    this.strobeStrength = this.reducedMotion ? 0.35 : 1.0;
    this.strobeAge = 0;
    if (this.reducedMotion && !this.destroyed) {
      this.renderSingleFrame(0.016, false);
    }
  }

  private scheduleNext() {
    if (this.rafId || this.destroyed || this.paused || this.reducedMotion) return;
    this.rafId = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.rafId = 0;
    if (this.destroyed || this.paused || this.reducedMotion) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.renderSingleFrame(dt, this.hasMoved);
    this.scheduleNext();
  };

  private renderSingleFrame(dt: number, stampUv: boolean) {
    if (!this.driver) return;

    this.elapsed += this.reducedMotion ? 0 : dt;
    this.idleTimer += dt;

    const scrollNorm = Math.max(0, window.scrollY / Math.max(1, window.innerHeight));

    // Smooth optical drafting loupe follow
    const blend = this.reducedMotion ? 1 : 1 - Math.exp(-11 * dt);
    this.lensX += (this.input.ptrX - this.lensX) * blend;
    this.lensY += (this.input.ptrY - this.lensY) * blend;

    const wantLens =
      !this.isMobile &&
      this.hasMoved &&
      this.input.ptrActive &&
      !this.input.hoveringInteractive &&
      this.idleTimer < 3.4 &&
      scrollNorm < 0.72;
    const alphaTarget = wantLens ? 1 : 0;
    const alphaBlend = 1 - Math.exp(-10 * dt);
    this.lensAlpha += (alphaTarget - this.lensAlpha) * alphaBlend;
    if (this.lensAlpha < 0.005) this.lensAlpha = 0;

    // Enlarger strobe decay
    if (this.strobeStrength > 0.002) {
      this.strobeAge += dt;
      this.strobeStrength *= Math.exp(-3.1 * dt);
    } else {
      this.strobeStrength = 0;
    }

    // Jadu easter egg decay/blend
    const jaduTarget = this.input.jaduActive ? 1 : 0;
    this.jaduStrength += (jaduTarget - this.jaduStrength) * (1 - Math.exp(-6 * dt));

    const frameState: CyanotypeFrameState = {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      time: this.elapsed,
      dt,
      ptrX: this.input.ptrX,
      ptrY: this.input.ptrY,
      prevPtrX: this.prevPtrX,
      prevPtrY: this.prevPtrY,
      ptrActive: this.input.ptrActive && scrollNorm < 0.92,
      stampUv: stampUv && !this.input.hoveringInteractive,
      lensX: this.lensX,
      lensY: this.lensY,
      lensAlpha: this.lensAlpha,
      strobeStrength: this.strobeStrength,
      strobeAge: this.strobeAge,
      strobeX: this.strobeX,
      strobeY: this.strobeY,
      scrollNorm,
      isMobile: this.isMobile,
      reducedMotion: this.reducedMotion,
      jaduStrength: this.jaduStrength,
    };

    fillUniforms(this.uniforms, frameState);
    this.uniforms[11] = this.input.ptrSpeed;

    this.driver.render(frameState, this.uniforms, this.needsClear);
    this.needsClear = false;

    this.prevPtrX = this.input.ptrX;
    this.prevPtrY = this.input.ptrY;

    this.callbacks.onTick?.({
      lensX: this.lensX,
      lensY: this.lensY,
      lensPxX: this.lensX * this.width,
      lensPxY: this.lensY * this.height,
      lensAlpha: this.lensAlpha,
      ptrPxX: this.input.ptrX * this.width,
      ptrPxY: this.input.ptrY * this.height,
      width: this.width,
      height: this.height,
      isMobile: this.isMobile,
    });
  }

  public dispose() {
    this.destroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.motionMQ?.removeEventListener('change', this.onMotionChange);
    this.driver?.dispose();
    this.driver = null;
    this.canvas.remove();
  }
}

import type { RendererBackend } from '../types';
import {
  SMUDGE_GLSL_COMP,
  SMUDGE_GLSL_PIGMENT,
  SMUDGE_GLSL_VELOCITY,
  SMUDGE_GLSL_VERT,
  SMUDGE_WGSL_COMP,
  SMUDGE_WGSL_SIM,
} from './smudgeShaders';

export interface SmudgeStateInput {
  pointerX: number;
  pointerY: number;
  pointerVx: number;
  pointerVy: number;
  pointerSpeed: number;
  pointerActive: boolean;
  pointerDown: boolean;
  jaduMode: boolean;
}

export interface SmudgeRendererOptions {
  onBackendChange?: (backend: RendererBackend) => void;
  getState: () => SmudgeStateInput;
  prefersReducedMotion: boolean;
}

export interface SmudgeRendererHandle {
  setAnchor: (anchorX: number, anchorY: number, handleWidthNorm: number, handleHeightNorm: number) => void;
  triggerClick: (nx: number, ny: number, strength?: number) => void;
  triggerFlare: () => void;
  getBackend: () => RendererBackend;
  dispose: () => void;
}

interface InternalSim {
  width: number;
  height: number;
  cssW: number;
  cssH: number;
  dpr: number;
  isMobile: number;
  simW: number;
  simH: number;
  anchorX: number;
  anchorY: number;
  handleW: number;
  handleH: number;
  lensX: number;
  lensY: number;
  lensVx: number;
  lensVy: number;
  clickX: number;
  clickY: number;
  clickAge: number;
  clickStr: number;
  flare: number;
  time: number;
  pointerDownSmooth: number;
  pointerActSmooth: number;
}

function getRestLensPos(isMobile: boolean): [number, number] {
  return isMobile ? [0.82, 0.68] : [0.865, 0.592];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function computeCanvasSize(el: HTMLCanvasElement) {
  const rect = el.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width || window.innerWidth));
  const cssH = Math.max(1, Math.round(rect.height || window.innerHeight));
  const isMobile = cssW < 768;
  const maxDpr = isMobile ? 1.5 : 1.75;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  const simMaxW = isMobile ? 256 : 448;
  const simScale = Math.min(1, simMaxW / cssW);
  const simW = Math.max(96, Math.round(cssW * simScale));
  const simH = Math.max(96, Math.round(cssH * simScale));
  return { cssW, cssH, dpr, width, height, simW, simH, isMobile };
}

// ═══════════════════════════════════════════════════════════════════════════
// Backend 1: WebGPU (WGSL 3-pass ping-pong fluid advection + full-res composite)
// ═══════════════════════════════════════════════════════════════════════════

interface WebGPUResources {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  sampler: GPUSampler;
  simUniformBuf: GPUBuffer;
  compUniformBuf: GPUBuffer;
  velPipeline: GPURenderPipeline;
  pigPipeline: GPURenderPipeline;
  compPipeline: GPURenderPipeline;
  velTex: [GPUTexture, GPUTexture];
  pigTex: [GPUTexture, GPUTexture];
  velViews: [GPUTextureView, GPUTextureView];
  pigViews: [GPUTextureView, GPUTextureView];
  velBGs: [GPUBindGroup, GPUBindGroup];
  pigBGs: [GPUBindGroup, GPUBindGroup];
  compBGs: [GPUBindGroup, GPUBindGroup];
  pingIdx: 0 | 1;
  simData: Float32Array;
  compData: Float32Array;
  recreateTargets: (simW: number, simH: number) => void;
  render: (s: InternalSim, inp: SmudgeStateInput, dt: number, reduced: number) => void;
  dispose: () => void;
}

async function initWebGPU(
  canvas: HTMLCanvasElement,
  simW: number,
  simH: number,
  onLost: () => void
): Promise<WebGPUResources | null> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
    return null;
  }

  let adapter: GPUAdapter | null = null;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) adapter = await navigator.gpu.requestAdapter();
  } catch {
    return null;
  }
  if (!adapter) return null;

  let device: GPUDevice;
  try {
    device = await adapter.requestDevice();
  } catch {
    return null;
  }

  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context) {
    device.destroy();
    return null;
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  try {
    context.configure({
      device,
      format,
      alphaMode: 'opaque',
    });
  } catch {
    device.destroy();
    return null;
  }

  device.lost.then((info) => {
    if (info.reason !== 'destroyed') {
      onLost();
    }
  });

  const simModule = device.createShaderModule({ label: 'smudge-sim', code: SMUDGE_WGSL_SIM });
  const compModule = device.createShaderModule({ label: 'smudge-comp', code: SMUDGE_WGSL_COMP });

  // Verify shader compilation cleanly before committing to WebGPU backend
  try {
    const [simInfo, compInfo] = await Promise.all([
      simModule.getCompilationInfo(),
      compModule.getCompilationInfo(),
    ]);
    const hasErr =
      simInfo.messages.some((m) => m.type === 'error') ||
      compInfo.messages.some((m) => m.type === 'error');
    if (hasErr) {
      device.destroy();
      return null;
    }
  } catch {
    // Some browsers omit getCompilationInfo; proceed safely
  }

  const simBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
    ],
  });

  const simPipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [simBGL] });

  const velPipeline = device.createRenderPipeline({
    layout: simPipelineLayout,
    vertex: { module: simModule, entryPoint: 'vs_main' },
    fragment: {
      module: simModule,
      entryPoint: 'fs_velocity',
      targets: [{ format: 'rgba8unorm' }],
    },
    primitive: { topology: 'triangle-list' },
  });

  const pigPipeline = device.createRenderPipeline({
    layout: simPipelineLayout,
    vertex: { module: simModule, entryPoint: 'vs_main' },
    fragment: {
      module: simModule,
      entryPoint: 'fs_pigment',
      targets: [{ format: 'rgba8unorm' }],
    },
    primitive: { topology: 'triangle-list' },
  });

  const compPipeline = device.createRenderPipeline({
    layout: simPipelineLayout,
    vertex: { module: compModule, entryPoint: 'vs_main' },
    fragment: {
      module: compModule,
      entryPoint: 'fs_main',
      targets: [{ format }],
    },
    primitive: { topology: 'triangle-list' },
  });

  const sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  });

  // 24 floats = 96 bytes (16-byte aligned!) for SimParams & CompParams
  const simData = new Float32Array(24);
  const compData = new Float32Array(28);
  const simUniformBuf = device.createBuffer({
    size: simData.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const compUniformBuf = device.createBuffer({
    size: compData.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const makeTarget = (w: number, h: number, label: string) => {
    const tex = device.createTexture({
      label,
      size: [w, h, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    // Initialize velocity to exact neutral 128/255 so rest frame has zero drift
    if (label.includes('vel')) {
      const init = new Uint8Array(w * h * 4);
      for (let i = 0; i < init.length; i += 4) {
        init[i] = 128;
        init[i + 1] = 128;
        init[i + 2] = 0;
        init[i + 3] = 255;
      }
      device.queue.writeTexture(
        { texture: tex },
        init,
        { bytesPerRow: w * 4, rowsPerImage: h },
        [w, h, 1]
      );
    }
    return tex;
  };

  let velTex: [GPUTexture, GPUTexture] = [
    makeTarget(simW, simH, 'smudge-vel-0'),
    makeTarget(simW, simH, 'smudge-vel-1'),
  ];
  let pigTex: [GPUTexture, GPUTexture] = [
    makeTarget(simW, simH, 'smudge-pig-0'),
    makeTarget(simW, simH, 'smudge-pig-1'),
  ];
  let velViews: [GPUTextureView, GPUTextureView] = [velTex[0].createView(), velTex[1].createView()];
  let pigViews: [GPUTextureView, GPUTextureView] = [pigTex[0].createView(), pigTex[1].createView()];

  const buildBindGroups = () => {
    const vBGs: [GPUBindGroup, GPUBindGroup] = [
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: simUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[0] },
          { binding: 3, resource: pigViews[0] },
        ],
      }),
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: simUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[1] },
          { binding: 3, resource: pigViews[1] },
        ],
      }),
    ];
    // Pigment pass reads newly written vel (1 - readIdx) and previous pig (readIdx)
    const pBGs: [GPUBindGroup, GPUBindGroup] = [
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: simUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[1] },
          { binding: 3, resource: pigViews[0] },
        ],
      }),
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: simUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[0] },
          { binding: 3, resource: pigViews[1] },
        ],
      }),
    ];
    const cBGs: [GPUBindGroup, GPUBindGroup] = [
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: compUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[1] },
          { binding: 3, resource: pigViews[1] },
        ],
      }),
      device.createBindGroup({
        layout: simBGL,
        entries: [
          { binding: 0, resource: { buffer: compUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velViews[0] },
          { binding: 3, resource: pigViews[0] },
        ],
      }),
    ];
    return { vBGs, pBGs, cBGs };
  };

  let { vBGs, pBGs, cBGs } = buildBindGroups();
  let pingIdx: 0 | 1 = 0;
  let disposed = false;

  const recreateTargets = (w: number, h: number) => {
    if (disposed) return;
    velTex[0].destroy();
    velTex[1].destroy();
    pigTex[0].destroy();
    pigTex[1].destroy();
    velTex = [makeTarget(w, h, 'smudge-vel-0'), makeTarget(w, h, 'smudge-vel-1')];
    pigTex = [makeTarget(w, h, 'smudge-pig-0'), makeTarget(w, h, 'smudge-pig-1')];
    velViews = [velTex[0].createView(), velTex[1].createView()];
    pigViews = [pigTex[0].createView(), pigTex[1].createView()];
    const built = buildBindGroups();
    vBGs = built.vBGs;
    pBGs = built.pBGs;
    cBGs = built.cBGs;
    pingIdx = 0;
  };

  const render = (s: InternalSim, inp: SmudgeStateInput, dt: number, reduced: number) => {
    if (disposed) return;
    const aspect = s.width / Math.max(1, s.height);

    // SimParams layout (24 floats = 96 bytes)
    simData[0] = s.simW;
    simData[1] = s.simH;
    simData[2] = 1 / s.simW;
    simData[3] = 1 / s.simH;
    simData[4] = inp.pointerX;
    simData[5] = inp.pointerY;
    simData[6] = inp.pointerVx;
    simData[7] = inp.pointerVy;
    simData[8] = s.clickX;
    simData[9] = s.clickY;
    simData[10] = s.anchorX;
    simData[11] = s.anchorY;
    simData[12] = s.time;
    simData[13] = dt;
    simData[14] = s.pointerDownSmooth;
    simData[15] = s.pointerActSmooth;
    simData[16] = s.clickAge;
    simData[17] = s.clickStr;
    simData[18] = s.flare;
    simData[19] = inp.jaduMode ? 1 : 0;
    simData[20] = aspect;
    simData[21] = inp.pointerSpeed;
    simData[22] = 0;
    simData[23] = 0;
    device.queue.writeBuffer(simUniformBuf, 0, simData);

    // CompParams layout (28 floats = 112 bytes)
    compData[0] = s.width;
    compData[1] = s.height;
    compData[2] = inp.pointerX;
    compData[3] = inp.pointerY;
    compData[4] = inp.pointerVx;
    compData[5] = inp.pointerVy;
    compData[6] = s.lensX;
    compData[7] = s.lensY;
    compData[8] = s.lensVx;
    compData[9] = s.lensVy;
    compData[10] = s.clickX;
    compData[11] = s.clickY;
    compData[12] = s.anchorX;
    compData[13] = s.anchorY;
    compData[14] = s.handleW;
    compData[15] = s.handleH;
    compData[16] = s.time;
    compData[17] = aspect;
    compData[18] = s.pointerActSmooth;
    compData[19] = s.pointerDownSmooth;
    compData[20] = inp.pointerSpeed;
    compData[21] = s.clickAge;
    compData[22] = s.clickStr;
    compData[23] = s.flare;
    compData[24] = inp.jaduMode ? 1 : 0;
    compData[25] = s.isMobile;
    compData[26] = reduced;
    compData[27] = 0;
    device.queue.writeBuffer(compUniformBuf, 0, compData);

    const readIdx = pingIdx;
    const writeIdx: 0 | 1 = readIdx === 0 ? 1 : 0;

    const encoder = device.createCommandEncoder();

    if (reduced < 0.5) {
      // Pass A: Velocity update
      const vPass = encoder.beginRenderPass({
        colorAttachments: [
          { view: velViews[writeIdx], loadOp: 'clear', storeOp: 'store', clearValue: { r: 128 / 255, g: 128 / 255, b: 0, a: 1 } },
        ],
      });
      vPass.setPipeline(velPipeline);
      vPass.setBindGroup(0, vBGs[readIdx]);
      vPass.draw(3);
      vPass.end();

      // Pass B: Pigment advection
      const pPass = encoder.beginRenderPass({
        colorAttachments: [
          { view: pigViews[writeIdx], loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
        ],
      });
      pPass.setPipeline(pigPipeline);
      pPass.setBindGroup(0, pBGs[readIdx]);
      pPass.draw(3);
      pPass.end();
    }

    // Pass C: Final archival composite + droplet lens
    const screenView = context.getCurrentTexture().createView();
    const cPass = encoder.beginRenderPass({
      colorAttachments: [
        { view: screenView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0.89, g: 0.886, b: 0.87, a: 1 } },
      ],
    });
    cPass.setPipeline(compPipeline);
    cPass.setBindGroup(0, cBGs[readIdx]);
    cPass.draw(3);
    cPass.end();

    device.queue.submit([encoder.finish()]);
    pingIdx = writeIdx;
  };

  const dispose = () => {
    disposed = true;
    velTex[0].destroy();
    velTex[1].destroy();
    pigTex[0].destroy();
    pigTex[1].destroy();
    simUniformBuf.destroy();
    compUniformBuf.destroy();
    try {
      context.unconfigure();
    } catch {
      // ignore
    }
    device.destroy();
  };

  return {
    device,
    context,
    format,
    sampler,
    simUniformBuf,
    compUniformBuf,
    velPipeline,
    pigPipeline,
    compPipeline,
    velTex,
    pigTex,
    velViews,
    pigViews,
    velBGs: vBGs,
    pigBGs: pBGs,
    compBGs: cBGs,
    pingIdx,
    simData,
    compData,
    recreateTargets,
    render,
    dispose,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Backend 2: WebGL2 GLSL ES 3.00 (full-parity 3-pass ping-pong pipeline)
// ═══════════════════════════════════════════════════════════════════════════

interface WebGL2Resources {
  recreateTargets: (simW: number, simH: number) => void;
  render: (s: InternalSim, inp: SmudgeStateInput, dt: number, reduced: number) => void;
  dispose: () => void;
}

function compileGL(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkGL(gl: WebGL2RenderingContext, vSrc: string, fSrc: string): WebGLProgram | null {
  const vs = compileGL(gl, gl.VERTEX_SHADER, vSrc);
  const fs = compileGL(gl, gl.FRAGMENT_SHADER, fSrc);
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

function initWebGL2(
  canvas: HTMLCanvasElement,
  simW: number,
  simH: number,
  onLost: () => void
): WebGL2Resources | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const velProg = linkGL(gl, SMUDGE_GLSL_VERT, SMUDGE_GLSL_VELOCITY);
  const pigProg = linkGL(gl, SMUDGE_GLSL_VERT, SMUDGE_GLSL_PIGMENT);
  const compProg = linkGL(gl, SMUDGE_GLSL_VERT, SMUDGE_GLSL_COMP);
  if (!velProg || !pigProg || !compProg) {
    if (velProg) gl.deleteProgram(velProg);
    if (pigProg) gl.deleteProgram(pigProg);
    if (compProg) gl.deleteProgram(compProg);
    return null;
  }

  const vao = gl.createVertexArray();
  const handleLost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);

  const makeTarget = (w: number, h: number, isVel: boolean) => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const init = new Uint8Array(w * h * 4);
    if (isVel) {
      for (let i = 0; i < init.length; i += 4) {
        init[i] = 128;
        init[i + 1] = 128;
        init[i + 2] = 0;
        init[i + 3] = 255;
      }
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, init);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo };
  };

  let vel = [makeTarget(simW, simH, true), makeTarget(simW, simH, true)];
  let pig = [makeTarget(simW, simH, false), makeTarget(simW, simH, false)];
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  let pingIdx: 0 | 1 = 0;

  const getLocs = (p: WebGLProgram, names: string[]) => {
    const map: Record<string, WebGLUniformLocation | null> = {};
    for (const n of names) map[n] = gl.getUniformLocation(p, n);
    return map;
  };

  const velU = getLocs(velProg, [
    'u_prevVel', 'u_invRes', 'u_pointer', 'u_pointerVel', 'u_clickPos',
    'u_time', 'u_dt', 'u_pointerDown', 'u_pointerAct', 'u_clickAge',
    'u_clickStr', 'u_jadu', 'u_aspect',
  ]);
  const pigU = getLocs(pigProg, [
    'u_velTex', 'u_prevPig', 'u_pointer', 'u_clickPos', 'u_anchor',
    'u_time', 'u_dt', 'u_pointerDown', 'u_pointerAct', 'u_clickAge',
    'u_clickStr', 'u_aspect', 'u_speed',
  ]);
  const compU = getLocs(compProg, [
    'u_velTex', 'u_pigTex', 'u_resolution', 'u_pointer', 'u_pointerVel',
    'u_lensPos', 'u_lensVel', 'u_clickPos', 'u_anchor', 'u_handleSize',
    'u_time', 'u_aspect', 'u_pointerAct', 'u_pointerDown', 'u_speed',
    'u_clickAge', 'u_clickStr', 'u_flare', 'u_jadu', 'u_isMobile', 'u_reduced',
  ]);

  const recreateTargets = (w: number, h: number) => {
    for (const t of [...vel, ...pig]) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    vel = [makeTarget(w, h, true), makeTarget(w, h, true)];
    pig = [makeTarget(w, h, false), makeTarget(w, h, false)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    pingIdx = 0;
  };

  const render = (s: InternalSim, inp: SmudgeStateInput, dt: number, reduced: number) => {
    const aspect = s.width / Math.max(1, s.height);
    const readIdx = pingIdx;
    const writeIdx: 0 | 1 = readIdx === 0 ? 1 : 0;

    gl.bindVertexArray(vao);

    if (reduced < 0.5) {
      // Pass A: Velocity
      gl.bindFramebuffer(gl.FRAMEBUFFER, vel[writeIdx].fbo);
      gl.viewport(0, 0, s.simW, s.simH);
      gl.useProgram(velProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, vel[readIdx].tex);
      gl.uniform1i(velU.u_prevVel, 0);
      gl.uniform2f(velU.u_invRes, 1 / s.simW, 1 / s.simH);
      gl.uniform2f(velU.u_pointer, inp.pointerX, inp.pointerY);
      gl.uniform2f(velU.u_pointerVel, inp.pointerVx, inp.pointerVy);
      gl.uniform2f(velU.u_clickPos, s.clickX, s.clickY);
      gl.uniform1f(velU.u_time, s.time);
      gl.uniform1f(velU.u_dt, dt);
      gl.uniform1f(velU.u_pointerDown, s.pointerDownSmooth);
      gl.uniform1f(velU.u_pointerAct, s.pointerActSmooth);
      gl.uniform1f(velU.u_clickAge, s.clickAge);
      gl.uniform1f(velU.u_clickStr, s.clickStr);
      gl.uniform1f(velU.u_jadu, inp.jaduMode ? 1 : 0);
      gl.uniform1f(velU.u_aspect, aspect);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass B: Pigment
      gl.bindFramebuffer(gl.FRAMEBUFFER, pig[writeIdx].fbo);
      gl.viewport(0, 0, s.simW, s.simH);
      gl.useProgram(pigProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, vel[writeIdx].tex);
      gl.uniform1i(pigU.u_velTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, pig[readIdx].tex);
      gl.uniform1i(pigU.u_prevPig, 1);
      gl.uniform2f(pigU.u_pointer, inp.pointerX, inp.pointerY);
      gl.uniform2f(pigU.u_clickPos, s.clickX, s.clickY);
      gl.uniform2f(pigU.u_anchor, s.anchorX, s.anchorY);
      gl.uniform1f(pigU.u_time, s.time);
      gl.uniform1f(pigU.u_dt, dt);
      gl.uniform1f(pigU.u_pointerDown, s.pointerDownSmooth);
      gl.uniform1f(pigU.u_pointerAct, s.pointerActSmooth);
      gl.uniform1f(pigU.u_clickAge, s.clickAge);
      gl.uniform1f(pigU.u_clickStr, s.clickStr);
      gl.uniform1f(pigU.u_aspect, aspect);
      gl.uniform1f(pigU.u_speed, inp.pointerSpeed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Pass C: Final composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, s.width, s.height);
    gl.useProgram(compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, vel[writeIdx].tex);
    gl.uniform1i(compU.u_velTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pig[writeIdx].tex);
    gl.uniform1i(compU.u_pigTex, 1);
    gl.uniform2f(compU.u_resolution, s.width, s.height);
    gl.uniform2f(compU.u_pointer, inp.pointerX, inp.pointerY);
    gl.uniform2f(compU.u_pointerVel, inp.pointerVx, inp.pointerVy);
    gl.uniform2f(compU.u_lensPos, s.lensX, s.lensY);
    gl.uniform2f(compU.u_lensVel, s.lensVx, s.lensVy);
    gl.uniform2f(compU.u_clickPos, s.clickX, s.clickY);
    gl.uniform2f(compU.u_anchor, s.anchorX, s.anchorY);
    gl.uniform2f(compU.u_handleSize, s.handleW, s.handleH);
    gl.uniform1f(compU.u_time, s.time);
    gl.uniform1f(compU.u_aspect, aspect);
    gl.uniform1f(compU.u_pointerAct, s.pointerActSmooth);
    gl.uniform1f(compU.u_pointerDown, s.pointerDownSmooth);
    gl.uniform1f(compU.u_speed, inp.pointerSpeed);
    gl.uniform1f(compU.u_clickAge, s.clickAge);
    gl.uniform1f(compU.u_clickStr, s.clickStr);
    gl.uniform1f(compU.u_flare, s.flare);
    gl.uniform1f(compU.u_jadu, inp.jaduMode ? 1 : 0);
    gl.uniform1f(compU.u_isMobile, s.isMobile);
    gl.uniform1f(compU.u_reduced, reduced);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    pingIdx = writeIdx;
  };

  return {
    recreateTargets,
    render,
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
      for (const t of [...vel, ...pig]) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      gl.deleteVertexArray(vao);
      gl.deleteProgram(velProg);
      gl.deleteProgram(pigProg);
      gl.deleteProgram(compProg);
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Backend 3: High-craft Canvas2D archival fallback
// ═══════════════════════════════════════════════════════════════════════════

interface TrailPt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  down: number;
}

function initCanvas2D(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  let paperCanvas: HTMLCanvasElement | null = null;
  let cachedW = 0;
  let cachedH = 0;
  const trail: TrailPt[] = [];

  const bakePaper = (w: number, h: number) => {
    paperCanvas = document.createElement('canvas');
    paperCanvas.width = w;
    paperCanvas.height = h;
    const pctx = paperCanvas.getContext('2d');
    if (!pctx) return;
    const grad = pctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E4E3DF');
    grad.addColorStop(0.55, '#DFDED9');
    grad.addColorStop(1, '#D5D4CE');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, w, h);

    // Subtle paper grain
    const img = pctx.getImageData(0, 0, w, h);
    const data = img.data;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() - 0.5) * 14;
      data[i] = clamp(data[i] + n, 0, 255);
      data[i + 1] = clamp(data[i + 1] + n, 0, 255);
      data[i + 2] = clamp(data[i + 2] + n - 1, 0, 255);
    }
    pctx.putImageData(img, 0, 0);

    // Creases
    pctx.strokeStyle = 'rgba(120, 118, 112, 0.14)';
    pctx.lineWidth = Math.max(1.5, w * 0.002);
    pctx.beginPath();
    pctx.moveTo(w * 0.43, 0);
    pctx.quadraticCurveTo(w * 0.45, h * 0.5, w * 0.40, h);
    pctx.stroke();

    // Fiber hairs (whisper-thin & sparse)
    pctx.strokeStyle = 'rgba(38, 36, 40, 0.14)';
    for (let i = 0; i < 24; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const fl = 4 + rand() * 10;
      const fa = rand() * Math.PI * 2;
      pctx.lineWidth = 0.5 + rand() * 0.4;
      pctx.beginPath();
      pctx.moveTo(fx, fy);
      pctx.quadraticCurveTo(
        fx + Math.cos(fa) * fl * 0.5 + (rand() - 0.5) * 6,
        fy + Math.sin(fa) * fl * 0.5 + (rand() - 0.5) * 6,
        fx + Math.cos(fa) * fl,
        fy + Math.sin(fa) * fl
      );
      pctx.stroke();
    }
    cachedW = w;
    cachedH = h;
  };

  const render = (s: InternalSim, inp: SmudgeStateInput, dt: number) => {
    if (!paperCanvas || cachedW !== s.width || cachedH !== s.height) {
      bakePaper(s.width, s.height);
    }
    if (paperCanvas) ctx.drawImage(paperCanvas, 0, 0);

    const w = s.width;
    const h = s.height;
    const ax = s.anchorX * w;
    const ay = s.anchorY * h;
    const hw = Math.max(s.handleW, 0.22) * w;
    const sway = Math.sin(s.time * 0.85) * w * 0.006;

    // Update smear trail
    if (inp.pointerActive && inp.pointerSpeed > 0.04) {
      trail.push({
        x: inp.pointerX * w,
        y: inp.pointerY * h,
        vx: inp.pointerVx,
        vy: inp.pointerVy,
        life: 1,
        down: s.pointerDownSmooth,
      });
      if (trail.length > 26) trail.shift();
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 0.65;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }

    // 1. Cool steel halo
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax - hw * 0.14, ay - h * 0.02);
    ctx.quadraticCurveTo(ax - hw * 0.08 + sway, ay + h * 0.24, w * 0.72, h * 1.06);
    ctx.strokeStyle = 'rgba(132, 137, 151, 0.42)';
    ctx.lineWidth = w * 0.11;
    ctx.filter = `blur(${Math.round(w * 0.022)}px)`;
    ctx.stroke();
    ctx.restore();

    // 2. Molten apricot/vermilion sweeping flame behind right edge
    ctx.save();
    const fireGrad = ctx.createLinearGradient(w * 0.56, ay, w, h * 0.65);
    fireGrad.addColorStop(0, '#ED7B4F');
    fireGrad.addColorStop(0.5, '#EC5F33');
    fireGrad.addColorStop(1, '#E3341B');
    ctx.fillStyle = fireGrad;
    ctx.beginPath();
    ctx.moveTo(ax + hw * 0.12, ay - h * 0.02);
    ctx.quadraticCurveTo(ax + hw * 0.24 + sway, ay + h * 0.16, w * 1.04, h * 0.36);
    ctx.lineTo(w * 1.04, h * 1.04);
    ctx.lineTo(w * 0.62, h * 1.04);
    ctx.closePath();
    ctx.filter = `blur(${Math.round(w * 0.014)}px)`;
    ctx.fill();
    ctx.restore();

    // 3. Obsidian corner pool & S-curve ribbons
    ctx.save();
    ctx.fillStyle = '#0B0C0F';
    ctx.beginPath();
    ctx.moveTo(ax - hw * 0.11, ay - h * 0.02);
    ctx.quadraticCurveTo(ax - hw * 0.04 + sway, ay + h * 0.24, w * 0.64, h * 1.04);
    ctx.lineTo(w * 1.04, h * 1.04);
    ctx.lineTo(w * 1.04, h * 0.48);
    ctx.quadraticCurveTo(ax + hw * 0.28 + sway, ay + h * 0.20, ax + hw * 0.15, ay - h * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4. Rose-crimson under-bleed glow
    ctx.save();
    const crimGrad = ctx.createRadialGradient(w * 0.78, h * 0.85, w * 0.02, w * 0.78, h * 0.85, w * 0.22);
    crimGrad.addColorStop(0, 'rgba(204, 18, 57, 0.82)');
    crimGrad.addColorStop(1, 'rgba(204, 18, 57, 0)');
    ctx.fillStyle = crimGrad;
    ctx.fillRect(w * 0.5, h * 0.55, w * 0.5, h * 0.45);
    ctx.restore();

    // 5. Interactive cursor trail smudges
    for (const pt of trail) {
      const rad = (24 + pt.down * 22) * pt.life * s.dpr;
      const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
      g.addColorStop(0, `rgba(236, 95, 51, ${pt.life * 0.26})`);
      g.addColorStop(0.6, `rgba(204, 18, 57, ${pt.life * 0.12})`);
      g.addColorStop(1, 'rgba(204, 18, 57, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Translucent liquid-glass droplet lens
    const lx = s.lensX * w;
    const ly = s.lensY * h;
    const lr = Math.min(w, h) * (s.isMobile > 0.5 ? 0.048 : 0.054);
    ctx.save();
    const dGrad = ctx.createRadialGradient(lx - lr * 0.35, ly - lr * 0.35, lr * 0.1, lx, ly, lr);
    dGrad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    dGrad.addColorStop(0.75, 'rgba(255, 250, 245, 0.08)');
    dGrad.addColorStop(1, 'rgba(255, 248, 242, 0.42)');
    ctx.fillStyle = dGrad;
    ctx.strokeStyle = 'rgba(255, 248, 242, 0.68)';
    ctx.lineWidth = Math.max(1.1, 1.35 * s.dpr);
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Click shockwave ring
    if (s.clickStr > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(236, 95, 51, ${s.clickStr * 0.55})`;
      ctx.lineWidth = Math.max(1.5, 2.2 * s.dpr);
      ctx.beginPath();
      ctx.arc(s.clickX * w, s.clickY * h, s.clickAge * h * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  return {
    render,
    dispose: () => {
      paperCanvas = null;
      trail.length = 0;
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Public Factory: Auto-selecting WebGPU -> WebGL2 -> Canvas2D Engine
// ═══════════════════════════════════════════════════════════════════════════

export function createSmudgeRenderer(
  hostEl: HTMLElement,
  options: SmudgeRendererOptions
): SmudgeRendererHandle {
  const spawnCanvas = () => {
    const c = document.createElement('canvas');
    c.className = 'smudge-canvas';
    c.setAttribute('aria-hidden', 'true');
    hostEl.replaceChildren(c);
    const sz = computeCanvasSize(c);
    c.width = sz.width;
    c.height = sz.height;
    return { canvas: c, size: sz };
  };

  let { canvas, size: initSize } = spawnCanvas();
  const [restLX, restLY] = getRestLensPos(initSize.isMobile);

  const sim: InternalSim = {
    width: initSize.width,
    height: initSize.height,
    cssW: initSize.cssW,
    cssH: initSize.cssH,
    dpr: initSize.dpr,
    isMobile: initSize.isMobile ? 1 : 0,
    simW: initSize.simW,
    simH: initSize.simH,
    anchorX: initSize.isMobile ? 0.56 : 0.58,
    anchorY: initSize.isMobile ? 0.53 : 0.62,
    handleW: initSize.isMobile ? 0.62 : 0.44,
    handleH: initSize.isMobile ? 0.08 : 0.14,
    lensX: restLX,
    lensY: restLY,
    lensVx: 0,
    lensVy: 0,
    clickX: 0.72,
    clickY: 0.68,
    clickAge: 0,
    clickStr: 0,
    flare: 0,
    time: 0,
    pointerDownSmooth: 0,
    pointerActSmooth: 0,
  };

  let backend: RendererBackend = 'canvas2d';
  let wgpu: WebGPUResources | null = null;
  let wgl2: WebGL2Resources | null = null;
  let c2d: ReturnType<typeof initCanvas2D> = null;
  let disposed = false;
  let isVisible = true;
  let isHidden = typeof document !== 'undefined' ? document.hidden : false;
  let rafId = 0;
  let lastNow = performance.now();

  const reportBackend = (b: RendererBackend) => {
    backend = b;
    options.onBackendChange?.(b);
  };

  const handleResize = () => {
    if (disposed) return;
    const sz = computeCanvasSize(canvas);
    const changedMain = sz.width !== sim.width || sz.height !== sim.height;
    const changedSim = sz.simW !== sim.simW || sz.simH !== sim.simH;
    sim.width = sz.width;
    sim.height = sz.height;
    sim.cssW = sz.cssW;
    sim.cssH = sz.cssH;
    sim.dpr = sz.dpr;
    sim.isMobile = sz.isMobile ? 1 : 0;
    sim.simW = sz.simW;
    sim.simH = sz.simH;
    if (changedMain) {
      canvas.width = sz.width;
      canvas.height = sz.height;
    }
    if (changedSim) {
      wgpu?.recreateTargets(sz.simW, sz.simH);
      wgl2?.recreateTargets(sz.simW, sz.simH);
    }
    if (options.prefersReducedMotion) drawFrame(0.016);
  };

  const drawFrame = (dt: number) => {
    if (disposed) return;
    const inp = options.getState();
    const reduced = options.prefersReducedMotion ? 1 : 0;

    if (!options.prefersReducedMotion) {
      sim.time += dt;
    }

    // Smooth active / pointer-down envelopes
    const actTarget = inp.pointerActive ? 1 : 0;
    sim.pointerActSmooth += (actTarget - sim.pointerActSmooth) * (1 - Math.exp(-8 * dt));
    const downTarget = inp.pointerDown ? 1 : 0;
    sim.pointerDownSmooth += (downTarget - sim.pointerDownSmooth) * (1 - Math.exp(-12 * dt));

    // Spring-lagged molten liquid-glass droplet lens
    // Rests on the iconic molten vermilion crest when cursor leaves; detaches & tracks cursor!
    const [rX, rY] = getRestLensPos(sim.isMobile > 0.5);
    const bobX = Math.sin(sim.time * 0.72) * 0.008;
    const bobY = Math.cos(sim.time * 0.94) * 0.011;
    const targetLX = inp.pointerActive && !options.prefersReducedMotion ? inp.pointerX : rX + bobX;
    const targetLY = inp.pointerActive && !options.prefersReducedMotion ? inp.pointerY : rY + bobY;

    const stiffness = inp.pointerActive ? 82 : 28;
    const damping = inp.pointerActive ? 13 : 8.5;
    const ax = (targetLX - sim.lensX) * stiffness - sim.lensVx * damping;
    const ay = (targetLY - sim.lensY) * stiffness - sim.lensVy * damping;
    sim.lensVx += ax * dt;
    sim.lensVy += ay * dt;
    sim.lensX = clamp(sim.lensX + sim.lensVx * dt, -0.05, 1.05);
    sim.lensY = clamp(sim.lensY + sim.lensVy * dt, -0.05, 1.05);

    // Click shockwave & flare decay
    if (sim.clickStr > 0.002) {
      sim.clickAge += dt;
      sim.clickStr *= Math.exp(-2.3 * dt);
    } else {
      sim.clickStr = 0;
    }
    sim.flare *= Math.exp(-3.2 * dt);
    if (sim.flare < 0.002) sim.flare = 0;

    try {
      if (wgpu) {
        wgpu.render(sim, inp, dt, reduced);
      } else if (wgl2) {
        wgl2.render(sim, inp, dt, reduced);
      } else if (c2d) {
        c2d.render(sim, inp, dt);
      }
    } catch {
      // Safe per-frame degradation on a brand-new canvas if a GPU surface loses validity mid-frame
      if (wgpu) {
        wgpu.dispose();
        wgpu = null;
        startFallback(true);
      } else if (wgl2) {
        wgl2.dispose();
        wgl2 = null;
        const fresh = spawnCanvas();
        canvas = fresh.canvas;
        c2d = initCanvas2D(canvas);
        reportBackend('canvas2d');
      }
    }
  };

  const loop = (now: number) => {
    if (disposed || options.prefersReducedMotion) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    if (isVisible && !isHidden) {
      drawFrame(dt);
    }
    rafId = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    cancelAnimationFrame(rafId);
    if (options.prefersReducedMotion) {
      drawFrame(0.016);
      return;
    }
    lastNow = performance.now();
    rafId = requestAnimationFrame(loop);
  };

  const startFallback = (needsFreshCanvas = false) => {
    if (disposed) return;
    // Never reuse a WebGPU-locked canvas for WebGL2 or Canvas2D
    if (needsFreshCanvas) {
      const fresh = spawnCanvas();
      canvas = fresh.canvas;
    }
    wgl2 = initWebGL2(canvas, sim.simW, sim.simH, () => {
      if (disposed) return;
      wgl2?.dispose();
      wgl2 = null;
      const fresh = spawnCanvas();
      canvas = fresh.canvas;
      c2d = initCanvas2D(canvas);
      reportBackend('canvas2d');
      if (options.prefersReducedMotion) drawFrame(0.016);
    });
    if (wgl2) {
      reportBackend('webgl2');
      startLoop();
      return;
    }
    const fresh = spawnCanvas();
    canvas = fresh.canvas;
    c2d = initCanvas2D(canvas);
    reportBackend('canvas2d');
    startLoop();
  };

  // Boot: try WebGPU primary -> WebGL2 -> Canvas2D
  void initWebGPU(canvas, sim.simW, sim.simH, () => {
    if (disposed) return;
    wgpu?.dispose();
    wgpu = null;
    startFallback(true);
  }).then((res) => {
    if (disposed) {
      res?.dispose();
      return;
    }
    if (res) {
      wgpu = res;
      reportBackend('webgpu');
      startLoop();
    } else {
      // Check if canvas was touched by WebGPU getContext('webgpu') during failed init
      startFallback(true);
    }
  });

  // Pause cleanly when hero leaves viewport or tab is hidden
  const onVis = () => {
    isHidden = document.hidden;
    if (!isHidden) lastNow = performance.now();
  };
  document.addEventListener('visibilitychange', onVis);

  const ro = new ResizeObserver(() => handleResize());
  ro.observe(hostEl);

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((e) => e.isIntersecting);
        if (isVisible) lastNow = performance.now();
      },
      { threshold: 0.01 }
    );
    io.observe(hostEl);
  }

  return {
    setAnchor: (ax, ay, hw, hh) => {
      sim.anchorX = clamp(ax, 0.15, 0.92);
      sim.anchorY = clamp(ay, 0.25, 0.88);
      sim.handleW = clamp(hw, 0.18, 0.9);
      sim.handleH = clamp(hh, 0.04, 0.35);
      if (options.prefersReducedMotion) drawFrame(0.016);
    },
    triggerClick: (nx, ny, strength = 1) => {
      sim.clickX = clamp(nx, 0, 1);
      sim.clickY = clamp(ny, 0, 1);
      sim.clickAge = 0;
      sim.clickStr = Math.max(sim.clickStr, clamp(strength, 0.2, 1.4));
      sim.flare = Math.max(sim.flare, 0.65);
      if (options.prefersReducedMotion) drawFrame(0.016);
    },
    triggerFlare: () => {
      sim.clickX = sim.anchorX + sim.handleW * 0.12;
      sim.clickY = sim.anchorY + 0.05;
      sim.clickAge = 0;
      sim.clickStr = 1.05;
      sim.flare = 1.0;
      if (options.prefersReducedMotion) drawFrame(0.016);
    },
    getBackend: () => backend,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      io?.disconnect();
      wgpu?.dispose();
      wgpu = null;
      wgl2?.dispose();
      wgl2 = null;
      c2d?.dispose();
      c2d = null;
      hostEl.replaceChildren();
    },
  };
}

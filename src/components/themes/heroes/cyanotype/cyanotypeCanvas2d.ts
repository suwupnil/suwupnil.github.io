// Canvas2D fallback renderer for Cyanotype Cross when neither WebGPU nor WebGL2 is available.
// Pre-bakes a high-resolution offscreen plate featuring the matte carbon void, paper dust/fibers,
// fold creases, tilted asymmetric Greek cross, Prussian silver-halide emulsion, mezzotint stipple,
// and 45° cross-hatching, then composites a live fading UV exposure trail & drafting loupe.

export interface CyanotypeFrameState {
  width: number;
  height: number;
  dpr: number;
  time: number;
  dt: number;
  ptrX: number;
  ptrY: number;
  prevPtrX: number;
  prevPtrY: number;
  ptrActive: boolean;
  stampUv: boolean;
  lensX: number;
  lensY: number;
  lensAlpha: number;
  strobeStrength: number;
  strobeAge: number;
  strobeX: number;
  strobeY: number;
  scrollNorm: number;
  isMobile: boolean;
  reducedMotion: boolean;
  jaduStrength: number;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm3(x: number, y: number): number {
  let sum = 0;
  let amp = 0.55;
  let px = x;
  let py = y;
  for (let i = 0; i < 3; i++) {
    sum += amp * vnoise(px, py);
    const nx = px * 0.8 - py * 0.6;
    const ny = px * 0.6 + py * 0.8;
    px = nx * 2.06 + 7.1;
    py = ny * 2.06 - 4.3;
    amp *= 0.48;
  }
  return sum;
}

const RAMP: Array<[number, [number, number, number]]> = [
  [0.0, [12, 19, 24]],
  [0.22, [30, 67, 96]],
  [0.48, [64, 98, 123]],
  [0.68, [94, 145, 173]],
  [0.85, [150, 204, 232]],
  [0.95, [200, 220, 230]],
  [1.0, [240, 238, 241]],
];

function sampleRamp(tIn: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tIn));
  for (let i = 0; i < RAMP.length - 1; i++) {
    const [t0, c0] = RAMP[i];
    const [t1, c1] = RAMP[i + 1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return [
        c0[0] + (c1[0] - c0[0]) * f,
        c0[1] + (c1[1] - c0[1]) * f,
        c0[2] + (c1[2] - c0[2]) * f,
      ];
    }
  }
  return RAMP[RAMP.length - 1][1];
}

export class CyanotypeCanvas2DEngine {
  private ctx: CanvasRenderingContext2D;
  private baseCanvas: HTMLCanvasElement;
  private baseCtx: CanvasRenderingContext2D;
  private trailCanvas: HTMLCanvasElement;
  private trailCtx: CanvasRenderingContext2D;
  private bakedW = 0;
  private bakedH = 0;
  private bakedMobile = false;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas2D context unavailable');
    this.ctx = ctx;

    this.baseCanvas = document.createElement('canvas');
    const bCtx = this.baseCanvas.getContext('2d', { alpha: false });
    if (!bCtx) throw new Error('Offscreen base Canvas2D unavailable');
    this.baseCtx = bCtx;

    this.trailCanvas = document.createElement('canvas');
    const tCtx = this.trailCanvas.getContext('2d');
    if (!tCtx) throw new Error('Offscreen trail Canvas2D unavailable');
    this.trailCtx = tCtx;
  }

  private bakeBasePlate(w: number, h: number, isMobile: boolean) {
    // Bake at modest resolution (max 960px wide) for crisp mezzotint stipple + snappy init
    const scale = Math.min(1, 960 / Math.max(w, 1));
    const bw = Math.max(2, Math.round(w * scale));
    const bh = Math.max(2, Math.round(h * scale));
    this.baseCanvas.width = bw;
    this.baseCanvas.height = bh;
    this.trailCanvas.width = Math.max(2, Math.round(w * 0.5));
    this.trailCanvas.height = Math.max(2, Math.round(h * 0.5));

    const img = this.baseCtx.createImageData(bw, bh);
    const data = img.data;
    const aspect = bw / bh;
    const vCenter = isMobile ? 0.495 : 0.492;
    const vHalfW = isMobile ? 0.242 : 0.129;
    const tilt = isMobile ? 0.02 : 0.039;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const hPivotY = isMobile ? 0.455 : 0.468;
    const hHalfH = isMobile ? 0.145 : 0.175;

    for (let y = 0; y < bh; y++) {
      const uy = y / bh;
      const f1 = Math.exp(-Math.pow((uy - 0.188) * bh * 0.72, 2));
      const f2 = Math.exp(-Math.pow((uy - 0.785) * bh * 0.68, 2));
      for (let x = 0; x < bw; x++) {
        const ux = x / bw;
        const idx = (y * bw + x) * 4;

        // Carbon void + toner mottling + fine grain
        const ign = ((52.9829189 * ((x * 0.06711056 + y * 0.00583715) % 1)) % 1) - 0.5;
        const voidBase = 18 + fbm3(ux * 3.8, uy * 3.8) * 10 + ign * 14;
        let r = voidBase * 0.96 + (f1 * 12 + f2 * 9);
        let g = voidBase + (f1 * 12 + f2 * 9);
        let b = voidBase * 1.04 + (f1 * 13 + f2 * 10);

        const tornV = (vnoise(uy * 72, 2.7) - 0.5) * 0.0018;
        const inV = Math.abs(ux - vCenter + tornV) < vHalfW;

        const rx = (ux - 0.5) * aspect;
        const ry = uy - hPivotY;
        const hRotX = rx * ct - ry * st;
        const hRotY = rx * st + ry * ct;
        const tornH = (vnoise(hRotX * 48, 14.3) - 0.5) * 0.0018;
        const inH = Math.abs(hRotY + tornH) < hHalfH;

        if (inV || inH) {
          const flow = fbm3((inH ? hRotX : ux * aspect) * 2.5 + 3.1, (inH ? hRotY : uy) * 2.9 + 1.7);
          const pool = Math.hypot((ux - 0.5) * 2.8, (uy - 0.49) * 5.8);
          const darken = pool < 1.05 ? 0.42 + 0.58 * (pool / 1.05) : 1.0;
          const hatch = Math.sin((x + y) * 1.05) * 0.032;
          let e = Math.max(0, Math.min(1, flow * 1.08 * darken + (inH ? 0.04 : 0)));
          e = Math.max(0, Math.min(1, e + ign * 0.3 + hatch));
          const [er, eg, eb] = sampleRamp(e);
          r = er + f1 * 10 + f2 * 9;
          g = eg + f1 * 11 + f2 * 10;
          b = eb + f1 * 12 + f2 * 11;
        }

        // Sparse white dust specks
        if (hash2(x * 0.77, y * 0.91) > 0.9965) {
          r += 110;
          g += 118;
          b += 126;
        }

        data[idx] = Math.max(0, Math.min(255, r));
        data[idx + 1] = Math.max(0, Math.min(255, g));
        data[idx + 2] = Math.max(0, Math.min(255, b));
        data[idx + 3] = 255;
      }
    }
    this.baseCtx.putImageData(img, 0, 0);

    // Paint subtle curved paper fibers across carbon void
    this.baseCtx.save();
    this.baseCtx.strokeStyle = 'rgba(220, 232, 240, 0.24)';
    this.baseCtx.lineWidth = 0.75;
    const count = isMobile ? 16 : 36;
    for (let i = 0; i < count; i++) {
      const fx = hash2(i * 3.1, 1.7) * bw;
      const fy = hash2(i * 2.3, 9.4) * bh;
      const ang = hash2(i * 5.7, 4.2) * Math.PI * 2;
      const len = 8 + hash2(i * 7.9, 2.1) * 18;
      const cx = fx + Math.cos(ang + 0.5) * len * 0.5;
      const cy = fy + Math.sin(ang + 0.5) * len * 0.5;
      this.baseCtx.beginPath();
      this.baseCtx.moveTo(fx, fy);
      this.baseCtx.quadraticCurveTo(cx, cy, fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      this.baseCtx.stroke();
    }
    this.baseCtx.restore();

    this.bakedW = w;
    this.bakedH = h;
    this.bakedMobile = isMobile;
  }

  render(state: CyanotypeFrameState) {
    const { width, height, dpr, isMobile } = state;
    const targetW = Math.max(2, Math.round(width * dpr));
    const targetH = Math.max(2, Math.round(height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    if (
      Math.abs(width - this.bakedW) > 12 ||
      Math.abs(height - this.bakedH) > 12 ||
      isMobile !== this.bakedMobile
    ) {
      this.bakeBasePlate(width, height, isMobile);
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.baseCanvas, 0, 0, targetW, targetH);

    // Update decaying UV exposure trail on offscreen half-res canvas
    const tw = this.trailCanvas.width;
    const th = this.trailCanvas.height;
    const tCtx = this.trailCtx;
    tCtx.save();
    tCtx.globalCompositeOperation = 'destination-out';
    tCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.25, state.dt * (state.reducedMotion ? 1.8 : 0.7))})`;
    tCtx.fillRect(0, 0, tw, th);
    tCtx.restore();

    if (state.ptrActive && state.stampUv) {
      tCtx.save();
      const grad = tCtx.createRadialGradient(
        state.ptrX * tw,
        state.ptrY * th,
        0,
        state.ptrX * tw,
        state.ptrY * th,
        (isMobile ? 0.068 : 0.048) * th
      );
      grad.addColorStop(0, 'rgba(240, 238, 241, 0.85)');
      grad.addColorStop(0.45, 'rgba(181, 219, 240, 0.42)');
      grad.addColorStop(1, 'rgba(150, 204, 232, 0)');
      tCtx.strokeStyle = 'rgba(240, 238, 241, 0.55)';
      tCtx.lineWidth = Math.max(8, (isMobile ? 0.06 : 0.04) * th);
      tCtx.lineCap = 'round';
      tCtx.beginPath();
      tCtx.moveTo(state.prevPtrX * tw, state.prevPtrY * th);
      tCtx.lineTo(state.ptrX * tw, state.ptrY * th);
      tCtx.stroke();
      tCtx.fillStyle = grad;
      tCtx.beginPath();
      tCtx.arc(state.ptrX * tw, state.ptrY * th, (isMobile ? 0.07 : 0.05) * th, 0, Math.PI * 2);
      tCtx.fill();
      tCtx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.82;
    ctx.drawImage(this.trailCanvas, 0, 0, targetW, targetH);
    ctx.restore();

    // Click enlarger strobe flash
    if (state.strobeStrength > 0.01) {
      const sx = state.strobeX * targetW;
      const sy = state.strobeY * targetH;
      const ringR = state.strobeAge * Math.max(targetW, targetH) * 0.92;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(181, 219, 240, ${state.strobeStrength * 0.22})`;
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.strokeStyle = `rgba(240, 238, 241, ${state.strobeStrength * 0.65})`;
      ctx.lineWidth = 10 * dpr;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, ringR), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle scroll fade into carbon void
    if (state.scrollNorm > 0.45) {
      const alpha = Math.min(0.86, ((state.scrollNorm - 0.45) / 0.73) * 0.86);
      ctx.fillStyle = `rgba(17, 19, 21, ${alpha})`;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    // Optical circular drafting loupe
    if (state.lensAlpha > 0.02 && !isMobile) {
      const lx = state.lensX * targetW;
      const ly = state.lensY * targetH;
      const r = 27 * dpr;
      ctx.save();
      ctx.globalAlpha = state.lensAlpha;
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.clip();
      // Slight magnification of underlying canvas
      const srcR = (r / 1.18) * (this.baseCanvas.width / targetW);
      const srcX = state.lensX * this.baseCanvas.width - srcR;
      const srcY = state.lensY * this.baseCanvas.height - srcR;
      ctx.drawImage(this.baseCanvas, srcX, srcY, srcR * 2, srcR * 2, lx - r, ly - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(181, 219, 240, 0.14)';
      ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
      // Hairline crosshair inside loupe
      ctx.strokeStyle = 'rgba(240, 246, 250, 0.65)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(lx - r + 4 * dpr, ly);
      ctx.lineTo(lx + r - 4 * dpr, ly);
      ctx.moveTo(lx, ly - r + 4 * dpr);
      ctx.lineTo(lx, ly + r - 4 * dpr);
      ctx.stroke();
      ctx.restore();

      // 2px chromatic silver-halide rim
      ctx.save();
      ctx.globalAlpha = state.lensAlpha;
      ctx.strokeStyle = 'rgba(235, 206, 173, 0.65)';
      ctx.lineWidth = 2.2 * dpr;
      ctx.beginPath();
      ctx.arc(lx, ly, r + 0.8 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(181, 219, 240, 0.92)';
      ctx.lineWidth = 1.4 * dpr;
      ctx.beginPath();
      ctx.arc(lx, ly, r - 0.5 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  dispose() {
    this.baseCanvas.width = 0;
    this.baseCanvas.height = 0;
    this.trailCanvas.width = 0;
    this.trailCanvas.height = 0;
  }
}

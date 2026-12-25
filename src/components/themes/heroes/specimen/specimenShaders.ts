export type SpecimenBackend = 'webgpu' | 'webgl2' | 'canvas2d';

/** 6 x vec4<f32> = 24 floats = 96 bytes */
export const SPECIMEN_UNIFORM_FLOATS = 24;
export const SPECIMEN_UNIFORM_BYTE_SIZE = SPECIMEN_UNIFORM_FLOATS * 4;

export interface SpecimenUniformState {
  width: number;
  height: number;
  dpr: number;
  time: number;
  /** Smoothed pointer normalized in [0,1] (top-left origin) */
  pointerX: number;
  pointerY: number;
  /** Smoothed pointer velocity */
  velX: number;
  velY: number;
  /** Smoothed spring loupe center normalized in [0,1] (top-left origin) */
  loupeX: number;
  loupeY: number;
  /** Loupe radius in CSS pixels */
  loupeRadiusPx: number;
  /** Optical magnification factor (1.0 .. 1.65) */
  zoom: number;
  /** Pointer speed magnitude [0..8] */
  speed: number;
  /** Loupe visibility alpha [0..1] */
  loupeAlpha: number;
  /** Decaying click focus-snap impulse [0..1] */
  clickPulse: number;
  /** Click ring age in seconds */
  clickAge: number;
  /** Normalized click origin [0..1] (top-left) */
  clickX: number;
  clickY: number;
  /** Dorsal plate rect normalized in [0..1] (top-left: x, y, w, h) */
  dorsalX: number;
  dorsalY: number;
  dorsalW: number;
  dorsalH: number;
  /** Normalized hero scroll progress [0..1] */
  scroll: number;
  /** Reduced motion flag */
  reducedMotion: boolean;
  /** Highlighted anatomy index (0=none, 1=Ommatidia, 2=Vertex, 3=Antennae, 4=Pronotum, 5=Mandibles, 6=Elytra) */
  activeCallout: number;
  /** Intro reveal progress [0..1] */
  intro: number;
}

export interface BeetleGeometryMetrics {
  cx: number;
  cy: number;
  unit: number;
  isMobile: boolean;
}

/**
 * Shared exact coordinate frame used by BOTH the GPU shaders (WGSL/GLSL)
 * AND the React SVG hairline leader lines so callouts lock sub-pixel tight
 * at every viewport aspect ratio.
 */
export function getBeetleMetrics(width: number, height: number, scroll = 0): BeetleGeometryMetrics {
  const aspect = width / Math.max(1, height);
  const isMobile = aspect < 0.85;
  const cx = width * 0.5;
  // Scroll gently sinks the carapace down like unpinning an archival plate
  const sinkPx = scroll * height * 0.055;
  const cy = height * (isMobile ? 0.845 : 0.895) + sinkPx;
  const unit = isMobile
    ? Math.min(width * 0.54, height * 0.38)
    : Math.min(width * 0.255, height * 0.375);
  return { cx, cy, unit, isMobile };
}

export function beetleLocalToPx(
  bx: number,
  by: number,
  m: BeetleGeometryMetrics
): { x: number; y: number } {
  return { x: m.cx + bx * m.unit, y: m.cy + by * m.unit };
}

export const BEETLE_ANCHORS = {
  ommatidia: { bx: -0.155, by: -0.455 },
  vertex: { bx: 0.0, by: -0.535 },
  antennae: { bx: 0.545, by: -0.785 },
  pronotum: { bx: -0.42, by: -0.34 },
  mandibles: { bx: -0.025, by: -0.2 },
  elytra: { bx: 0.675, by: 0.02 },
  loupePark: { bx: 0.44, by: -0.56 },
} as const;

export function packSpecimenUniforms(out: Float32Array, s: SpecimenUniformState): void {
  const wPx = Math.max(1, s.width * s.dpr);
  const hPx = Math.max(1, s.height * s.dpr);
  const m = getBeetleMetrics(s.width, s.height, s.scroll);

  // vec4 uRes: (wPx, hPx, dpr, time)
  out[0] = wPx;
  out[1] = hPx;
  out[2] = s.dpr;
  out[3] = s.time;

  // vec4 uPointer: (ptrX, ptrY, velX, velY)
  out[4] = s.pointerX;
  out[5] = s.pointerY;
  out[6] = s.velX;
  out[7] = s.velY;

  // vec4 uLens: (loupeX, loupeY, loupeRadiusPx * dpr, zoom)
  out[8] = s.loupeX;
  out[9] = s.loupeY;
  out[10] = s.loupeRadiusPx * s.dpr;
  out[11] = s.zoom;

  // vec4 uState: (speed, loupeAlpha, clickPulse, clickAge)
  out[12] = s.speed;
  out[13] = s.loupeAlpha;
  out[14] = s.clickPulse;
  out[15] = s.clickAge;

  // vec4 uDorsal: (dorsalX, dorsalY, dorsalW, dorsalH)
  out[16] = s.dorsalX;
  out[17] = s.dorsalY;
  out[18] = s.dorsalW;
  out[19] = s.dorsalH;

  // vec4 uBeetle: (cxNorm, cyNorm, unitPx * dpr, packedFlags)
  // packedFlags encodes activeCallout integer + click/motion/intro packed cleanly:
  // Wait — we have room if we just expand to 7 vec4s? Keep 6 vec4s! We can compute
  // beetle metrics identically inside shader from uRes & scroll, and use uBeetle for
  // (clickX, clickY, scroll, activeCallout + reducedMotion*16.0)!
  out[20] = s.clickX;
  out[21] = s.clickY;
  out[22] = s.scroll;
  out[23] = s.activeCallout + (s.reducedMotion ? 16.0 : 0.0) + Math.min(0.999, Math.max(0, s.intro)) * 100.0;
  void m;
}

// ─────────────────────────────────────────────────────────────────────────
// WebGPU Primary Shader — WGSL
// ─────────────────────────────────────────────────────────────────────────
export const SPECIMEN_WGSL = /* wgsl */ `
struct Uniforms {
  uRes: vec4<f32>,
  uPointer: vec4<f32>,
  uLens: vec4<f32>,
  uState: vec4<f32>,
  uDorsal: vec4<f32>,
  uExtra: vec4<f32>,
};

@group(0) @binding(0) var<uniform> U: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  var out: VsOut;
  out.pos = vec4<f32>(positions[vid], 0.0, 1.0);
  return out;
}

const PI: f32 = 3.14159265359;

fn hash21(p_in: vec2<f32>) -> f32 {
  var p = fract(p_in * vec2<f32>(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn hash22(p_in: vec2<f32>) -> vec2<f32> {
  var p3 = fract(vec3<f32>(p_in.x, p_in.y, p_in.x) * vec3<f32>(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  let rot = mat2x2<f32>(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 4; i = i + 1) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2<f32>(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

// Voronoi returning vec2(minDist, edgeDistToCellWall)
fn voronoi(x: vec2<f32>) -> vec2<f32> {
  let n = floor(x);
  let f = fract(x);
  var mg = vec2<f32>(0.0);
  var mr = vec2<f32>(0.0);
  var md = 8.0;

  for (var j = -1; j <= 1; j = j + 1) {
    for (var i = -1; i <= 1; i = i + 1) {
      let g = vec2<f32>(f32(i), f32(j));
      let o = hash22(n + g) * 0.78 + 0.11;
      let r = g + o - f;
      let d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
      }
    }
  }

  var edge = 8.0;
  for (var j = -1; j <= 1; j = j + 1) {
    for (var i = -1; i <= 1; i = i + 1) {
      let g = mg + vec2<f32>(f32(i), f32(j));
      let o = hash22(n + g) * 0.78 + 0.11;
      let r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) {
        edge = min(edge, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  return vec2<f32>(sqrt(md), edge);
}

// Hexagonal grid for compound eye ommatidia facets
fn hexDist(p_in: vec2<f32>) -> vec2<f32> {
  let s = vec2<f32>(1.0, 1.7320508);
  let h = s * 0.5;
  let a = (p_in - s * floor(p_in / s)) - h;
  let b = ((p_in - h) - s * floor((p_in - h) / s)) - h;
  var gv = b;
  if (dot(a, a) < dot(b, b)) {
    gv = a;
  }
  let pa = abs(gv);
  let edge = 0.5 - max(dot(pa, normalize(s)), pa.x);
  return vec2<f32>(length(gv), edge);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn sdSegment(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sdRoundBox(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

// Exact pin 5-stop duotone velvet plum -> rose -> peach-blush ramp
fn duotoneLUT(t_in: f32) -> vec3<f32> {
  let t = clamp(t_in, 0.0, 1.0);
  let c0 = vec3<f32>(0.020, 0.008, 0.016); // #050204 obsidian
  let c1 = vec3<f32>(0.157, 0.078, 0.282); // #281448 eye-socket abyss violet
  let c2 = vec3<f32>(0.335, 0.140, 0.300); // #55244c velvet plum
  let c3 = vec3<f32>(0.680, 0.245, 0.340); // #ad3e57 dusty rose midtone
  let c4 = vec3<f32>(0.855, 0.375, 0.445); // #da6071 coral rose
  let c5 = vec3<f32>(0.968, 0.720, 0.775); // #f7b8c6 peach-blush specular peak

  if (t < 0.22) { return mix(c0, c1, t / 0.22); }
  if (t < 0.44) { return mix(c1, c2, (t - 0.22) / 0.22); }
  if (t < 0.68) { return mix(c2, c3, (t - 0.44) / 0.24); }
  if (t < 0.86) { return mix(c3, c4, (t - 0.68) / 0.18); }
  return mix(c4, c5, (t - 0.86) / 0.14);
}

// Sprayed dusty-rose pigment splatter field
fn pigmentSplatter(px: vec2<f32>, res: vec2<f32>, b: vec2<f32>) -> f32 {
  var dust = 0.0;
  let cell1 = px * 0.030;
  let id1 = floor(cell1);
  let f1 = fract(cell1) - 0.5;
  let h1 = hash21(id1 + vec2<f32>(7.3, 2.1));
  if (h1 > 0.885) {
    let jit = (hash22(id1) - 0.5) * 0.58;
    let rad = mix(0.035, 0.14, hash21(id1 + vec2<f32>(3.1, 9.7)));
    dust += (1.0 - smoothstep(rad * 0.25, rad, length(f1 - jit))) * 0.62;
  }

  let cell2 = px * 0.082;
  let id2 = floor(cell2);
  let f2 = fract(cell2) - 0.5;
  let h2 = hash21(id2 + vec2<f32>(19.4, 41.2));
  if (h2 > 0.86) {
    let jit = (hash22(id2 + vec2<f32>(1.7, 5.2)) - 0.5) * 0.60;
    let rad = mix(0.04, 0.15, hash21(id2 + vec2<f32>(8.2, 4.4)));
    dust += (1.0 - smoothstep(rad * 0.2, rad, length(f2 - jit))) * 0.52;
  }

  // Ultra-fine archival spray mist across obsidian ground
  let cell3 = px * 0.165;
  let id3 = floor(cell3);
  let f3 = fract(cell3) - 0.5;
  if (hash21(id3 + vec2<f32>(53.1, 12.8)) > 0.87) {
    let jit = (hash22(id3 + vec2<f32>(9.1, 3.3)) - 0.5) * 0.55;
    dust += (1.0 - smoothstep(0.02, 0.13, length(f3 - jit))) * 0.34;
  }

  // Organic rising spore/pigment spray right between the beetle antennae (matches reference.png!)
  let sprayDist = length((b - vec2<f32>(0.02, -0.78)) * vec2<f32>(1.35, 0.90));
  let sprayMask = exp(-sprayDist * sprayDist * 5.2);
  let sporeCell = b * 52.0;
  let sId = floor(sporeCell);
  let sF = fract(sporeCell) - 0.5;
  let sh = hash21(sId + vec2<f32>(11.2, 23.7));
  if (sh > 0.66) {
    let jit = (hash22(sId) - 0.5) * 0.62;
    let r = mix(0.05, 0.20, hash21(sId + vec2<f32>(5.4, 1.9)));
    dust += (1.0 - smoothstep(r * 0.1, r, length(sF - jit))) * sprayMask * 0.98;
  }

  let uv = px / res;
  let edgeBias = smoothstep(0.12, 0.72, max(abs(uv.x - 0.5) * 1.35, abs(uv.y - 0.45) * 1.2));
  let cornerSplatter = exp(-dot(uv - vec2<f32>(0.86, 0.92), uv - vec2<f32>(0.86, 0.92)) * 24.0);
  return clamp(dust * (0.68 + 0.68 * edgeBias + cornerSplatter * 1.15), 0.0, 1.0);
}

// Dorsal 4mm x 5mm top-down beetle plate rendered directly in GPU shader
fn evalDorsalBeetle(uv: vec2<f32>, rect: vec4<f32>, lightDir: vec2<f32>, t: f32) -> vec4<f32> {
  if (rect.z <= 0.001 || rect.w <= 0.001) { return vec4<f32>(0.0); }
  let local = (uv - rect.xy) / rect.zw;
  if (local.x < -0.05 || local.x > 1.05 || local.y < -0.05 || local.y > 1.05) {
    return vec4<f32>(0.0);
  }

  let aspect = (rect.z * U.uRes.x) / max(1.0, rect.w * U.uRes.y);
  let p = (local - 0.5) * vec2<f32>(aspect, 1.0);
  let frameSd = sdRoundBox((local - 0.5) * vec2<f32>(aspect, 1.0), vec2<f32>(aspect * 0.495, 0.495), 0.074);
  if (frameSd > 0.008) { return vec4<f32>(0.0); }
  let insideMask = 1.0 - smoothstep(-0.008, 0.004, frameSd);

  // Fine dark obsidian glass interior
  var col = vec3<f32>(0.028, 0.012, 0.021);

  // Crisp millimeter grid (10x8 subdivisions representing 5mm x 4mm plate)
  let gx = abs(fract(local.x * 10.0) - 0.5);
  let gy = abs(fract(local.y * 8.0) - 0.5);
  let gridMajor = max(
    1.0 - smoothstep(0.0, 0.032, abs(fract(local.x * 5.0) - 0.5)),
    1.0 - smoothstep(0.0, 0.032, abs(fract(local.y * 4.0) - 0.5))
  );
  let gridMinor = max(1.0 - smoothstep(0.0, 0.024, gx), 1.0 - smoothstep(0.0, 0.024, gy));
  col += vec3<f32>(0.55, 0.24, 0.34) * (gridMinor * 0.14 + gridMajor * 0.11);

  // Top-down beetle carapace facing LEFT (matches reference.png!)
  let bp = vec2<f32>(p.x + 0.015, p.y);
  let ap = vec2<f32>(bp.x, abs(bp.y));

  // Main oval elytra body (right 60%)
  let elytraQ = (bp - vec2<f32>(0.10, 0.0)) / vec2<f32>(0.42, 0.345);
  let elytraSd = (length(elytraQ) - 1.0) * 0.35;

  // Front shield pronotum dome (left)
  let proQ = (bp - vec2<f32>(-0.22, 0.0)) / vec2<f32>(0.245, 0.32);
  let proSd = (length(proQ) - 1.0) * 0.28;

  // Recessed head
  let headSd = (length((bp - vec2<f32>(-0.44, 0.0)) / vec2<f32>(0.095, 0.13)) - 1.0) * 0.10;
  let bodySd = smin(smin(elytraSd, proSd, 0.065), headSd, 0.025);

  // Articulated tarsi legs + delicate left antennae
  let leg1 = sdSegment(ap, vec2<f32>(-0.18, 0.28), vec2<f32>(-0.27, 0.42)) - 0.013;
  let leg2 = sdSegment(ap, vec2<f32>(0.02, 0.30), vec2<f32>(0.08, 0.42)) - 0.013;
  let leg3 = sdSegment(ap, vec2<f32>(0.25, 0.28), vec2<f32>(0.44, 0.37)) - 0.013;
  let leg4 = sdSegment(ap, vec2<f32>(0.42, 0.20), vec2<f32>(0.58, 0.25)) - 0.012;
  let dAnt1 = sdSegment(ap, vec2<f32>(-0.45, 0.06), vec2<f32>(-0.56, 0.16)) - 0.009;
  let dAnt2 = sdSegment(ap, vec2<f32>(-0.56, 0.16), vec2<f32>(-0.60, 0.30)) - 0.008;
  let legSd = min(min(min(leg1, leg2), min(leg3, leg4)), min(dAnt1, dAnt2));

  let legsMask = 1.0 - smoothstep(-0.004, 0.010, legSd);
  if (legsMask > 0.001) {
    col = mix(col, vec3<f32>(0.36, 0.15, 0.28), legsMask * 0.85);
  }

  let bodyMask = 1.0 - smoothstep(-0.004, 0.010, bodySd);
  if (bodyMask > 0.001) {
    let bodyNormX = clamp((bp.x + 0.46) / 0.96, 0.0, 1.0);
    let domeZ = sqrt(max(0.02, 1.0 - clamp(dot(bp / vec2<f32>(0.52, 0.35), bp / vec2<f32>(0.52, 0.35)), 0.0, 0.99)));
    var N = normalize(vec3<f32>((bp.x - 0.02) * 1.4, bp.y * 2.1, domeZ * 0.95));

    // Fine archival punctate striae grooves along elytra + pronotum suture
    var groove = 0.0;
    var pit = 0.0;
    if (bp.x > -0.105) {
      let yWarp = bp.y * (1.0 + 0.28 * max(0.0, bp.x - 0.05));
      let stria = pow(0.5 + 0.5 * cos(yWarp * 76.0), 4.0);
      let bead = pow(0.5 + 0.5 * cos(bp.x * 68.0 + sin(bp.y * 22.0) * 0.7), 3.0);
      let elyArea = smoothstep(-0.10, 0.02, bp.x) * (1.0 - smoothstep(0.38, 0.51, bp.x));
      pit = stria * bead * elyArea;
      groove = stria * elyArea * 0.32;
      let seam = exp(-abs(bp.y) * 85.0) * smoothstep(-0.09, -0.02, bp.x);
      N.y += sin(yWarp * 76.0) * 0.20 * elyArea;
      N.x += sin(bp.x * 68.0) * 0.14 * pit;
      N = normalize(N);
      groove = max(groove + pit * 0.52, seam * 0.85);
    }

    // Crisp curved pronotum/elytra junction seam
    let proSeam = exp(-abs(bp.x + 0.09 + bp.y * bp.y * 0.38) * 62.0);
    // Pronotum fine stipple & rim crease
    let proRim = exp(-abs(proSd) * 42.0) * (1.0 - smoothstep(-0.12, 0.0, bp.x));
    let grain = fbm(bp * 46.0 + t * 0.015);
    let micro = fbm(bp * 110.0);

    let L = normalize(vec3<f32>(-0.75 + lightDir.x * 0.22, -0.30 + lightDir.y * 0.22, 0.58));
    let V = vec3<f32>(0.0, 0.0, 1.0);
    let H = normalize(L + V);
    let diff = max(0.0, (dot(N, L) + 0.26) / 1.26);
    let spec = pow(max(0.0, dot(N, H)), 38.0);
    let fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);

    // Rich archival museum specimen palette: warm terracotta-coral left -> bruised plum right!
    let warmLeft = 1.0 - smoothstep(0.14, 0.72, bodyNormX);
    let val = diff * 0.54 + warmLeft * 0.26 - groove * 0.34 - proSeam * 0.34 - proRim * 0.18 + (grain - 0.5) * 0.14 + (micro - 0.5) * 0.08;
    var bCol = mix(
      duotoneLUT(clamp(val, 0.12, 0.80)),
      vec3<f32>(0.78, 0.30, 0.30),
      warmLeft * diff * 0.44
    );
    // Crisp specular ridge glints along striae + subtle Fresnel rim (NO blown-out pink pill!)
    bCol += vec3<f32>(0.92, 0.58, 0.62) * spec * 0.24;
    bCol += vec3<f32>(0.88, 0.46, 0.56) * fres * 0.24;
    col = mix(col, bCol, bodyMask);
  }

  let shadow = exp(-max(0.0, bodySd) * 16.0) * 0.42 * (1.0 - bodyMask);
  col *= (1.0 - shadow);
  col += vec3<f32>(0.55, 0.22, 0.32) * exp(-abs(frameSd) * 60.0) * 0.22;

  return vec4<f32>(col, insideMask);
}

// Evaluate complete macro beetle carapace + porous pronotum dome + compound eyes + antennae + mandibles
fn evalMacroBeetle(
  b_in: vec2<f32>,
  lightDir: vec2<f32>,
  t: f32,
  activeCallout: f32,
  clickPulse: f32
) -> vec4<f32> {
  // Slight organic symmetry & gentle antennae breath
  let breath = sin(t * 0.92) * 0.012;
  let bx = b_in.x;
  let by = b_in.y;
  let ap = vec2<f32>(abs(bx), by);

  // Subtle early bailout far from the beetle silhouette
  if (by < -1.16 || abs(bx) > 1.18) {
    return vec4<f32>(0.0);
  }

  // ── 1. Wide Arched Honeycomb Pronotum Dome ──
  // Matches reference.png: grand sweeping horseshoe dome rising over the head
  let proCenter = vec2<f32>(0.0, -0.02);
  let proQ = (b_in - proCenter) / vec2<f32>(0.655, 0.615);
  let proOuterSd = length(proQ) - 1.0;
  // Slightly flatten lower bottom skirt so it fills cleanly into viewport base
  let proBaseClip = by - 0.56;
  let proSd = max(proOuterSd, proBaseClip);

  // Pronotum raised inner collar framing the head cavity
  let headWellSd = length((b_in - vec2<f32>(0.0, -0.05)) / vec2<f32>(0.365, 0.525)) - 1.0;
  let laceBand = smoothstep(0.0, 0.09, headWellSd) * (1.0 - smoothstep(-0.04, 0.01, proOuterSd));

  // ── 2. Flared Lateral Elytra Wing Shoulders (lower-left & lower-right) ──
  let elCenter = vec2<f32>(0.66, 0.24);
  let elQ = (ap - elCenter) / vec2<f32>(0.295, 0.455);
  let elRotAngle = 0.20;
  let elLocal = vec2<f32>(
    elQ.x * cos(elRotAngle) - elQ.y * sin(elRotAngle),
    elQ.x * sin(elRotAngle) + elQ.y * cos(elRotAngle)
  );
  let elSd = (length(elLocal) - 1.0) * 0.30;

  // ── 3. Curved Segmented Antennae (sweeping symmetrically outward & upward) ──
  var antSd = 10.0;
  var antParam = 0.0;
  // 8-segment arched spline from inner eye socket to velvety feathered club tip
  var p0 = vec2<f32>(0.075, -0.525);
  var p1 = vec2<f32>(0.185, -0.605 - breath * 0.3);
  var p2 = vec2<f32>(0.305, -0.665 - breath * 0.7);
  var p3 = vec2<f32>(0.425, -0.715 - breath * 1.1);
  var p4 = vec2<f32>(0.535, -0.768 - breath * 1.4);
  var p5 = vec2<f32>(0.625, -0.848 - breath * 1.6);
  var p6 = vec2<f32>(0.688, -0.922 - breath * 1.8);

  let segA0 = sdSegment(ap, p0, p1) - 0.022;
  let segA1 = sdSegment(ap, p1, p2) - 0.024;
  let segA2 = sdSegment(ap, p2, p3) - 0.025;
  let segA3 = sdSegment(ap, p3, p4) - 0.028;
  let segA4 = sdSegment(ap, p4, p5) - 0.042;
  let segA5 = sdSegment(ap, p5, p6) - 0.036;

  // Tapered flared club tip (brush-like feathered tip seen in reference.png!)
  let tipDist = length((ap - p6) * vec2<f32>(1.1, 0.85));
  let tipFlare = sdSegment(ap, p4, p6) - mix(0.026, 0.056, clamp((ap.x - 0.50) / 0.16, 0.0, 1.0));

  antSd = min(min(min(segA0, segA1), min(segA2, segA3)), min(min(segA4, segA5), tipFlare));
  // Subtle bead segmentation modulation along the antenna length
  let beadWave = sin(ap.x * 78.0 + ap.y * 24.0) * 0.0045;
  antSd += beadWave;
  antParam = clamp((ap.x - 0.08) / 0.62, 0.0, 1.0);
  // Subtle feathered fringe hairs on the club
  let clubHairNoise = fbm(ap * vec2<f32>(42.0, 95.0) + t * 0.03);
  if (tipDist < 0.16) {
    antSd += (clubHairNoise - 0.5) * 0.018 * smoothstep(0.45, 0.9, antParam);
  }

  // ── 4. Compound Eyes (Ommatidia ellipsoids) ──
  let eyeCenter = vec2<f32>(0.156, -0.422);
  let eyeLocal = ap - eyeCenter;
  let eAng = 0.24;
  let eRot = vec2<f32>(
    eyeLocal.x * cos(eAng) - eyeLocal.y * sin(eAng),
    eyeLocal.x * sin(eAng) + eyeLocal.y * cos(eAng)
  );
  let eyeQ = eRot / vec2<f32>(0.092, 0.146);
  let eyeSd = (length(eyeQ) - 1.0) * 0.11;

  // ── 5. Central Mandibles / Labrum Mouth Pocket ──
  let mandCenter = vec2<f32>(0.0, -0.195);
  let mandQ = (b_in - mandCenter) / vec2<f32>(0.135, 0.092);
  let mandSd = (length(mandQ) - 1.0) * 0.10;
  let labrumArch = length((b_in - vec2<f32>(0.0, -0.242)) / vec2<f32>(0.115, 0.048)) - 1.0;

  // ── 6. Lower Thorax Ventral Plate (thick glossy chitin belly) ──
  let bellyQ = (b_in - vec2<f32>(0.0, 0.24)) / vec2<f32>(0.42, 0.42);
  let bellySd = length(bellyQ) - 1.0;

  // Combine masks
  let proMask = 1.0 - smoothstep(-0.008, 0.012, proSd);
  let elMask = 1.0 - smoothstep(-0.004, 0.008, elSd);
  let antMask = 1.0 - smoothstep(-0.004, 0.009, antSd);
  let eyeMask = 1.0 - smoothstep(-0.004, 0.006, eyeSd);

  // Subtle translucent feathered fringe on the lace pronotum outer edge
  let totalAlpha = max(max(proMask, elMask), antMask);
  if (totalAlpha < 0.002) {
    return vec4<f32>(0.0);
  }

  let L = normalize(vec3<f32>(-0.34 + lightDir.x * 0.65, -0.58 + lightDir.y * 0.45, 0.74));
  let V = vec3<f32>(0.0, 0.0, 1.0);
  let H = normalize(L + V);

  // Slow museum lamp wet-chitin caustic drift
  let causticWarp = fbm(b_in * 3.8 + vec2<f32>(t * 0.055, -t * 0.04));
  let caustic = pow(0.5 + 0.5 * sin(b_in.x * 7.5 + b_in.y * 4.5 + causticWarp * 5.2 + t * 0.28), 5.0);

  // Base composite color
  var col = vec3<f32>(0.02, 0.008, 0.016);
  var alpha = 0.0;

  // ── Render Pronotum Dome & Organic Rounded Chitin Pores ──
  if (proMask > 0.002) {
    let rad = length(proQ);
    let domeZ = sqrt(max(0.02, 1.0 - min(0.99, rad * rad)));
    var N = normalize(vec3<f32>(proQ.x * 0.85, proQ.y * 0.92, domeZ * 0.9));

    // Multi-scale organic chitin micro-grain
    let micro = fbm(b_in * 24.0);
    let micro2 = fbm(b_in * 68.0 + vec2<f32>(4.2, 8.7));
    let warp = vec2<f32>(fbm(b_in * 9.5) - 0.5, fbm(b_in * 9.5 + vec2<f32>(6.1, 2.9)) - 0.5);

    // Organic domain-warped rounded pits (NOT polygonal stained glass!)
    let radialAngle = atan2(proQ.y, proQ.x);
    let polarUv = vec2<f32>(radialAngle * 6.4, log(max(0.28, rad)) * 8.6) + warp * 0.42;
    let vorL = voronoi(polarUv * vec2<f32>(1.1, 1.05));
    let vorM = voronoi(b_in * 22.0 + warp * 0.75 + vec2<f32>(2.1, 4.7));

    let outerFlange = smoothstep(0.50, 0.66, rad) * (1.0 - smoothstep(0.96, 1.02, rad));
    let midLace = smoothstep(0.43, 0.56, rad) * (1.0 - smoothstep(0.84, 0.95, rad));

    // Rounded oval cavity openings punched into continuous chitin flesh
    let pitRadL = mix(0.25, 0.36, micro);
    let pitL = (1.0 - smoothstep(pitRadL * 0.42, pitRadL, vorL.x)) * outerFlange;
    let pitRimL = exp(-abs(vorL.x - pitRadL * 0.98) * 14.0) * outerFlange;
    let pitM = (1.0 - smoothstep(0.11, 0.25, vorM.x)) * midLace;
    let poreDepth = clamp(pitL * 0.95 + pitM * 0.68, 0.0, 1.0);

    // Sculpted clypeus/frons bridge & ventral coxal folds (replaces smooth airbrush ball!)
    let headRidge = exp(-abs(bx) * 26.0) * smoothstep(-0.62, -0.35, by) * (1.0 - smoothstep(-0.30, -0.10, by));
    let fronsSlope = smoothstep(-0.56, -0.25, by) * exp(-abs(bx) * 6.5);
    let sternalFold = sin(ap.x * 11.0 - by * 9.5 + (micro - 0.5) * 1.6);
    let ventralZone = smoothstep(-0.12, 0.14, by) * (1.0 - smoothstep(0.35, 0.58, rad));

    N.x += (micro - 0.5) * 0.28 + (micro2 - 0.5) * 0.14 + (bx * 0.32) * headRidge + sign(bx) * sternalFold * 0.14 * ventralZone;
    N.y += (micro2 - 0.5) * 0.24 - 0.16 * fronsSlope + cos(by * 12.0) * 0.12 * ventralZone;
    N = normalize(N);

    let wrapDiff = max(0.0, (dot(N, L) + 0.38) / 1.38);
    let spec = pow(max(0.0, dot(N, H)), 22.0);
    let fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);

    let headMask = 1.0 - smoothstep(-0.08, 0.06, headWellSd);
    let neckShadow = exp(-length((b_in - vec2<f32>(0.0, -0.16)) / vec2<f32>(0.24, 0.15)) * 2.2) * 0.44;
    let ventralCrease = exp(-abs(bx) * 22.0) * smoothstep(-0.05, 0.22, by) * 0.34
                      + max(0.0, -sternalFold) * 0.18 * ventralZone;
    let cheekDome = exp(-dot((ap - vec2<f32>(0.18, 0.04)) / vec2<f32>(0.16, 0.18), (ap - vec2<f32>(0.18, 0.04)) / vec2<f32>(0.16, 0.18)) * 2.6);

    var lum = 0.26 + wrapDiff * 0.46 + (micro - 0.5) * 0.22 + (micro2 - 0.5) * 0.12;
    lum += headRidge * 0.24 + cheekDome * 0.14;
    lum -= neckShadow * 0.30 + ventralCrease;
    lum -= (1.0 - headMask) * 0.08;
    lum += caustic * 0.085;
    lum += (1.0 - smoothstep(0.0, 0.05, abs(proOuterSd))) * 0.15;

    var pCol = duotoneLUT(clamp(lum, 0.08, 0.90));
    let cavityCol = mix(vec3<f32>(0.08, 0.03, 0.14), vec3<f32>(0.22, 0.09, 0.28), fres);
    pCol = mix(pCol, cavityCol, clamp(poreDepth * 0.94, 0.0, 0.92));

    // Soft organic subsurface rose lip around each rounded chitin pore
    pCol += vec3<f32>(0.90, 0.52, 0.62) * pitRimL * (0.16 + wrapDiff * 0.18);
    pCol += vec3<f32>(0.96, 0.68, 0.75) * spec * (0.28 - poreDepth * 0.24);
    pCol += vec3<f32>(0.88, 0.40, 0.54) * fres * 0.22;

    let pronHi = select(0.0, 1.0, abs(activeCallout - 4.0) < 0.2) * laceBand;
    let vertHi = select(0.0, 1.0, abs(activeCallout - 2.0) < 0.2) * exp(-dot(b_in - vec2<f32>(0.0, -0.52), b_in - vec2<f32>(0.0, -0.52)) * 28.0);
    pCol += vec3<f32>(0.98, 0.72, 0.80) * (pronHi * 0.22 + vertHi * 0.38);

    // Select large outer fenestrations let obsidian void breathe slightly through
    let laceAlpha = mix(1.0, max(0.45, 1.0 - pitL * 0.55), outerFlange * 0.6) * proMask;
    col = mix(col, pCol, laceAlpha);
    alpha = max(alpha, proMask);
  }

  // ── Render Flared Lateral Elytra Wing Shoulders ──
  if (elMask > 0.002) {
    let elRad = length(elLocal);
    let elZ = sqrt(max(0.04, 1.0 - min(0.98, elRad * elRad)));
    let elMicro = fbm(b_in * 28.0 + vec2<f32>(1.3, 5.9));
    let elN = normalize(vec3<f32>(elLocal.x * sign(bx) * 0.85 + (elMicro - 0.5) * 0.22, elLocal.y * 0.75, elZ));
    let elWarp = vec2<f32>(fbm(b_in * 10.0) - 0.5, fbm(b_in * 10.0 + 3.7) - 0.5) * 0.65;
    let elVor = voronoi(vec2<f32>(ap.x * 16.0, by * 13.0) + elWarp + vec2<f32>(3.4, 1.2));
    let elPitRad = mix(0.22, 0.34, elMicro);
    let elPit = 1.0 - smoothstep(elPitRad * 0.42, elPitRad, elVor.x);
    let elRim = exp(-abs(elVor.x - elPitRad * 0.96) * 14.0);
    let elDiff = max(0.0, (dot(elN, L) + 0.36) / 1.36);
    let elSpec = pow(max(0.0, dot(elN, H)), 20.0);

    var eCol = duotoneLUT(clamp(0.34 + elDiff * 0.48 + (elMicro - 0.5) * 0.16 + caustic * 0.07, 0.12, 0.88));
    eCol = mix(eCol, vec3<f32>(0.10, 0.035, 0.16), elPit * 0.90);
    eCol += vec3<f32>(0.90, 0.54, 0.64) * elRim * 0.18;
    eCol += vec3<f32>(0.96, 0.68, 0.74) * elSpec * 0.22;

    let elHi = select(0.0, 1.0, abs(activeCallout - 6.0) < 0.2);
    eCol += vec3<f32>(0.96, 0.65, 0.75) * elHi * 0.22;
    eCol += vec3<f32>(0.94, 0.58, 0.68) * (1.0 - smoothstep(0.0, 0.025, abs(elSd))) * 0.26;
    col = mix(col, eCol, elMask);
    alpha = max(alpha, elMask);
  }

  // ── Render Sculpted Articulated Mandibles, Labrum & Buccal Cavity ──
  // Paired pincer jaws + carved upper labrum + cleft seam (NO flat dark oval!)
  let pincerSd = min(
    sdSegment(ap, vec2<f32>(0.125, -0.215), vec2<f32>(0.022, -0.178)) - 0.032,
    sdSegment(ap, vec2<f32>(0.095, -0.155), vec2<f32>(0.018, -0.152)) - 0.024
  );
  let mandCavityMask = 1.0 - smoothstep(-0.008, 0.018, mandSd);
  let pincerMask = 1.0 - smoothstep(-0.004, 0.010, pincerSd);
  if (mandCavityMask > 0.002 && proMask > 0.01) {
    let mGrain = fbm(b_in * 44.0);
    let mZ = sqrt(max(0.02, 1.0 - min(0.98, dot(mandQ, mandQ))));
    let mN = normalize(vec3<f32>(mandQ.x * 0.75 + (mGrain - 0.5) * 0.35, -mandQ.y * 0.85, mZ));
    let mDiff = max(0.0, (dot(mN, L) + 0.22) / 1.22);
    let lipRim = exp(-abs(labrumArch) * 16.0) * smoothstep(-0.29, -0.21, by);
    let buccalCleft = exp(-abs(bx) * 52.0) * smoothstep(-0.23, -0.17, by) * (1.0 - smoothstep(-0.14, -0.11, by));
    let socketDark = exp(-dot((b_in - vec2<f32>(0.0, -0.185)) / vec2<f32>(0.11, 0.06), (b_in - vec2<f32>(0.0, -0.185)) / vec2<f32>(0.11, 0.06)) * 1.8);

    // Deep plum cavity base softened into surrounding clypeus
    var mCol = duotoneLUT(clamp(0.18 + mDiff * 0.22 + (mGrain - 0.5) * 0.14 - socketDark * 0.16, 0.06, 0.52));
    // Sculpted chitin pincer jaw ridges
    let pincerLum = clamp(0.32 + mDiff * 0.36 + (mGrain - 0.5) * 0.16 - buccalCleft * 0.28, 0.10, 0.72);
    mCol = mix(mCol, duotoneLUT(pincerLum), pincerMask * 0.85);
    mCol += vec3<f32>(0.90, 0.54, 0.64) * lipRim * 0.36;
    mCol *= (1.0 - buccalCleft * 0.55);

    let mandHi = select(0.0, 1.0, abs(activeCallout - 5.0) < 0.2);
    mCol += vec3<f32>(0.98, 0.68, 0.78) * mandHi * 0.34;
    col = mix(col, mCol, mandCavityMask * 0.88);
  }

  // ── Render Twin Faceted Compound Eyes (Ommatidia Hex Grid!) ──
  if (eyeMask > 0.002) {
    let er2 = min(0.99, dot(eyeQ, eyeQ));
    let eyeZ = sqrt(max(0.01, 1.0 - er2));
    var eN = normalize(vec3<f32>(eyeQ.x * sign(bx) * 0.9, eyeQ.y * 0.85, eyeZ * 0.92));

    // Hexagonal ommatidia facet lattice
    let hex = hexDist(eRot * 88.0);
    let facetDome = 1.0 - smoothstep(0.0, 0.46, hex.x);
    let facetLine = 1.0 - smoothstep(0.02, 0.11, hex.y);
    eN = normalize(eN + vec3<f32>(sin(eRot.x * 260.0), cos(eRot.y * 260.0), 0.0) * 0.16);

    let eDiff = max(0.0, dot(eN, L));
    let eSpec = pow(max(0.0, dot(eN, H)), 48.0);
    let eFres = pow(1.0 - max(0.0, dot(eN, V)), 2.5);
    // Shimmering facet sparkle responding to cursor light & click pulse!
    let facetGlint = pow(max(0.0, facetDome), 3.0) * (0.25 + 0.75 * eDiff) * (1.0 + clickPulse * 1.4);

    // Rich deep bruised-violet compound eye core (#1c0e32 -> #422258 -> #f5b1be glints!)
    var eyeCol = mix(vec3<f32>(0.08, 0.04, 0.16), vec3<f32>(0.24, 0.11, 0.30), eDiff * 0.85 + eFres * 0.45);
    eyeCol = mix(eyeCol, vec3<f32>(0.92, 0.62, 0.76), facetGlint * 0.34);
    eyeCol *= mix(0.68, 1.15, facetDome);
    eyeCol += vec3<f32>(0.55, 0.25, 0.42) * facetLine * 0.12;
    eyeCol += vec3<f32>(1.0, 0.82, 0.88) * eSpec * 0.92;
    // Highlight crisp eye socket rim
    eyeCol += vec3<f32>(0.94, 0.60, 0.72) * eFres * 0.40;

    let eyeHi = select(0.0, 1.0, abs(activeCallout - 1.0) < 0.2);
    eyeCol += vec3<f32>(0.98, 0.74, 0.86) * eyeHi * 0.28;

    col = mix(col, eyeCol, eyeMask);
    alpha = max(alpha, eyeMask);
  }

  // ── Render Sweeping Segmented Antennae ──
  if (antMask > 0.002) {
    let antNoise = fbm(ap * vec2<f32>(52.0, 32.0));
    let antSeg = 0.5 + 0.5 * sin(antParam * 26.0);
    let antEdge = 1.0 - smoothstep(0.0, 0.015, abs(antSd));
    let antDiff = clamp(0.45 + 0.32 * antNoise + 0.22 * antSeg - 0.18 * (1.0 - antParam), 0.18, 0.96);
    var aCol = duotoneLUT(antDiff);
    // Warm backlit plum-rose antenna club tips
    aCol = mix(aCol, vec3<f32>(0.96, 0.66, 0.74), antEdge * 0.42 + smoothstep(0.65, 1.0, antParam) * 0.18);
    // Dark velvet tip fibers matching reference.png
    aCol *= mix(0.68, 1.12, smoothstep(0.25, 0.85, antNoise + (1.0 - antParam) * 0.35));

    let antHi = select(0.0, 1.0, abs(activeCallout - 3.0) < 0.2);
    aCol += vec3<f32>(0.98, 0.74, 0.84) * antHi * 0.32;

    col = mix(col, aCol, antMask);
    alpha = max(alpha, antMask);
  }

  return vec4<f32>(col, alpha);
}

// Evaluate complete scene at normalized UV (y=0 top, y=1 bottom)
fn evalScene(uv: vec2<f32>) -> vec3<f32> {
  let res = U.uRes.xy;
  let px = uv * res;
  let aspect = res.x / max(1.0, res.y);
  let isMobile = aspect < 0.85;
  let t = U.uRes.w;

  let scroll = U.uExtra.z;
  let packed = U.uExtra.w;
  let intro = clamp(floor(packed / 100.0) / 100.0, 0.0, 1.0); // unused fallback below
  let rem = packed - floor(packed / 100.0) * 100.0;
  let reduced = rem >= 16.0;
  let activeCallout = rem - select(0.0, 16.0, reduced);
  let animT = select(t, 12.0, reduced);

  let lightDir = vec2<f32>((U.uPointer.x - 0.5) * 0.85, (U.uPointer.y - 0.45) * 0.85);

  // Shared exact beetle metrics matching getBeetleMetrics() in TS
  let cx = res.x * 0.5;
  let cy = res.y * select(0.895, 0.845, isMobile) + scroll * res.y * 0.055;
  let unit = select(min(res.x * 0.255, res.y * 0.375), min(res.x * 0.54, res.y * 0.38), isMobile);
  let b = (px - vec2<f32>(cx, cy)) / max(1.0, unit);

  // ── Layer 0: Obsidian Velvet Plate + subtle museum spotlight ──
  var col = vec3<f32>(0.020, 0.008, 0.016); // #050204
  // Warm velvet rose ambient glow radiating behind the monumental beetle
  let bgGlowDist = length((uv - vec2<f32>(0.50, 0.78)) * vec2<f32>(1.15, 1.35));
  col += vec3<f32>(0.088, 0.022, 0.044) * exp(-bgGlowDist * bgGlowDist * 5.0);

  // Gentle rose ambient wash behind the upper monumental typography
  let topWash = exp(-dot((uv - vec2<f32>(0.34, 0.24)) * vec2<f32>(1.2, 1.9), (uv - vec2<f32>(0.34, 0.24)) * vec2<f32>(1.2, 1.9)) * 4.5);
  col += vec3<f32>(0.042, 0.012, 0.024) * topWash;

  // Soft mouse-tracking museum lamp halo
  let lampDist = length((uv - U.uPointer.xy) * vec2<f32>(aspect, 1.0));
  col += vec3<f32>(0.036, 0.011, 0.022) * exp(-lampDist * lampDist * 9.0);

  // ── Layer 1: Dusty-rose Pigment Splatter Field ──
  let dust = pigmentSplatter(px, res, b);
  col += vec3<f32>(0.74, 0.30, 0.40) * dust * 0.78;

  // ── Layer 2: Dorsal 4mm x 5mm Specimen Slide Plate ──
  let dorsal = evalDorsalBeetle(uv, U.uDorsal, lightDir, animT);
  col = mix(col, dorsal.rgb, dorsal.a);

  // ── Layer 3: Monumental Bottom Macro Beetle Carapace ──
  let beetle = evalMacroBeetle(b, lightDir, animT, activeCallout, U.uState.z);
  col = mix(col, beetle.rgb, beetle.a);

  // ── Click Aperture Focus-Snap Caustic Ring ──
  let clickPulse = U.uState.z;
  if (clickPulse > 0.005) {
    let clickAge = U.uState.w;
    let ringR = 0.045 + clickAge * 0.42;
    let dClick = length((uv - U.uExtra.xy) * vec2<f32>(aspect, 1.0));
    let ring = exp(-abs(dClick - ringR) * 85.0) * clickPulse;
    col += vec3<f32>(0.97, 0.66, 0.76) * ring * 0.68;
    // Secondary razor-thin inner echo
    let ring2 = exp(-abs(dClick - ringR * 0.68) * 120.0) * clickPulse;
    col += vec3<f32>(0.56, 0.90, 0.92) * ring2 * 0.16;
  }

  // Subtle vignette toward obsidian corners
  let vig = dot(uv - 0.5, uv - 0.5);
  col *= (1.0 - vig * 0.42);

  // Analog macro film grain quantized to 12fps so it feels organic, not TV static
  let grainTick = floor(animT * 12.0);
  let grain = (hash21(floor(px / max(1.0, U.uRes.z)) + vec2<f32>(grainTick * 17.3, grainTick * 43.1)) - 0.5);
  col += grain * 0.018;

  let _keep = intro;
  return max(col, vec3<f32>(0.0));
}

@fragment
fn fs_main(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> {
  let res = U.uRes.xy;
  let uv = pos.xy / max(res, vec2<f32>(1.0));

  // ── Layer 4: Signature Fresnel Liquid-Glass Magnifying Loupe ──
  let loupeAlpha = U.uState.y;
  let loupeR = U.uLens.z;
  let zoom = U.uLens.w;
  var col = vec3<f32>(0.0);
  var needBase = true;
  if (loupeAlpha > 0.005 && loupeR > 4.0) {
    let centerPx = U.uLens.xy * res;
    var delta = pos.xy - centerPx;

    // Velocity-based subtle gelatinous aspect stretch (max 6%)
    let vel = U.uPointer.zw;
    let spd = min(1.0, U.uState.x * 0.45);
    if (spd > 0.02) {
      let vLen = max(length(vel), 1e-4);
      let vDir = vel / vLen;
      let along = dot(delta, vDir);
      let perp = delta - vDir * along;
      delta = vDir * (along / (1.0 + spd * 0.055)) + perp * (1.0 + spd * 0.03);
    }

    let dist = length(delta);
    let r = dist / loupeR;
    if (r < 0.985 && loupeAlpha > 0.995) {
      needBase = false;
    }
    if (needBase) {
      col = evalScene(uv);
      // Soft floating glass ambient drop shadow outside bezel
      let shadowD = length(pos.xy - (centerPx + vec2<f32>(0.0, loupeR * 0.14))) / loupeR;
      let shadow = (1.0 - smoothstep(0.92, 1.30, shadowD)) * 0.42 * loupeAlpha * smoothstep(0.96, 1.0, r);
      col *= (1.0 - shadow);
    }

    if (r < 1.015) {
      let aaMask = (1.0 - smoothstep(0.985, 1.006, r)) * loupeAlpha;
      let r2 = clamp(r * r, 0.0, 1.0);
      let lensZ = sqrt(max(0.0, 1.0 - r2));
      let nl = vec3<f32>(delta / max(loupeR, 1.0), lensZ);

      // Barrel magnification: crisp optical zoom in center, smooth thick-glass meniscus edge bend
      let magBlend = mix(1.0 / max(zoom, 0.85), 1.0, pow(max(r2, 1e-5), 1.9));
      let radialNorm = select(delta / max(dist, 1e-4), vec2<f32>(0.0), dist < 0.001);
      // Slight inward cushion curvature near rim
      let edgeWarp = pow(max(r, 1e-5), 3.2) * (loupeR * 0.105);
      let baseOff = delta * magBlend - radialNorm * edgeWarp;

      // True 3-channel chromatic dispersion strictly near the outer glass rim!
      let dispStrength = (0.018 + spd * 0.022 + U.uState.z * 0.028) * pow(max(r, 1e-5), 2.5) * loupeR;
      let uvG = clamp((centerPx + baseOff) / res, vec2<f32>(0.0), vec2<f32>(1.0));
      var glassCol = evalScene(uvG);
      if (dispStrength > 0.65) {
        let uvR = clamp((centerPx + baseOff - radialNorm * dispStrength * 0.95) / res, vec2<f32>(0.0), vec2<f32>(1.0));
        let uvB = clamp((centerPx + baseOff + radialNorm * dispStrength * 1.15) / res, vec2<f32>(0.0), vec2<f32>(1.0));
        glassCol.r = evalScene(uvR).r;
        glassCol.b = evalScene(uvB).b;
      }

      // Subtle optical clarity lift (center stays crystal sharp, slightly richer contrast)
      glassCol = glassCol * 1.07 + vec3<f32>(0.018, 0.010, 0.016);

      // Internal glass meniscus thickness darkening near curved rim
      let meniscus = smoothstep(0.76, 0.995, r);
      glassCol *= (1.0 - meniscus * 0.24);

      // Thin chromatic rim fringe — warm rose outer, razor-thin optic cyan (#8fe6ec) bevel!
      let rimBand = smoothstep(0.87, 0.985, r) * (1.0 - smoothstep(0.992, 1.01, r));
      let rimAngle = atan2(nl.y, nl.x);
      let cyanArc = smoothstep(-0.3, 0.9, cos(rimAngle + 2.25)) * smoothstep(0.90, 0.985, r);
      let roseArc = smoothstep(-0.3, 0.9, cos(rimAngle - 0.85)) * smoothstep(0.89, 0.988, r);
      glassCol += vec3<f32>(0.561, 0.902, 0.925) * cyanArc * 0.34; // #8fe6ec razor-thin rim
      glassCol += vec3<f32>(0.96, 0.64, 0.72) * roseArc * 0.42;

      // Overhead curved museum light specular crescent
      let specDir = normalize(vec2<f32>(-0.58, -0.78));
      let specDot = dot(normalize(nl.xy + 1e-5), specDir);
      let arc1 = smoothstep(0.68, 0.96, specDot) * smoothstep(0.70, 0.84, r) * (1.0 - smoothstep(0.88, 0.96, r));
      let arc2 = smoothstep(0.80, 0.98, dot(normalize(nl.xy + 1e-5), -specDir)) * smoothstep(0.76, 0.90, r) * (1.0 - smoothstep(0.92, 0.98, r));
      glassCol += vec3<f32>(1.0, 0.93, 0.96) * arc1 * 0.56;
      glassCol += vec3<f32>(0.96, 0.72, 0.80) * arc2 * 0.24;

      // Crisp specular outer hairline bevel ring
      let bevel = smoothstep(0.958, 0.982, r) * (1.0 - smoothstep(0.988, 1.005, r));
      glassCol += vec3<f32>(0.97, 0.84, 0.88) * (bevel * 0.52 + rimBand * 0.14);

      col = select(mix(col, glassCol, aaMask), glassCol, !needBase);
    }
  } else {
    col = evalScene(uv);
  }

  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

// ─────────────────────────────────────────────────────────────────────────
// WebGL2 Parity Fallback Shader — GLSL ES 3.00
// ─────────────────────────────────────────────────────────────────────────
export const SPECIMEN_GLSL_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2(3.0, -1.0),
  vec2(-1.0, 3.0)
);
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

export const SPECIMEN_GLSL_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform vec4 uRes;
uniform vec4 uPointer;
uniform vec4 uLens;
uniform vec4 uState;
uniform vec4 uDorsal;
uniform vec4 uExtra;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

vec2 voronoi(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g) * 0.78 + 0.11;
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
      }
    }
  }
  float edge = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = hash22(n + g) * 0.78 + 0.11;
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) {
        edge = min(edge, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  return vec2(sqrt(md), edge);
}

vec2 hexDist(vec2 p) {
  vec2 s = vec2(1.0, 1.7320508);
  vec2 h = s * 0.5;
  vec2 a = mod(p, s) - h;
  vec2 b = mod(p - h, s) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 pa = abs(gv);
  float edge = 0.5 - max(dot(pa, normalize(s)), pa.x);
  return vec2(length(gv), edge);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

vec3 duotoneLUT(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.020, 0.008, 0.016);
  vec3 c1 = vec3(0.157, 0.078, 0.282);
  vec3 c2 = vec3(0.335, 0.140, 0.300);
  vec3 c3 = vec3(0.680, 0.245, 0.340);
  vec3 c4 = vec3(0.855, 0.375, 0.445);
  vec3 c5 = vec3(0.968, 0.720, 0.775);
  if (t < 0.22) return mix(c0, c1, t / 0.22);
  if (t < 0.44) return mix(c1, c2, (t - 0.22) / 0.22);
  if (t < 0.68) return mix(c2, c3, (t - 0.44) / 0.24);
  if (t < 0.86) return mix(c3, c4, (t - 0.68) / 0.18);
  return mix(c4, c5, (t - 0.86) / 0.14);
}

float pigmentSplatter(vec2 px, vec2 res, vec2 b) {
  float dust = 0.0;
  vec2 cell1 = px * 0.030;
  vec2 id1 = floor(cell1);
  vec2 f1 = fract(cell1) - 0.5;
  if (hash21(id1 + vec2(7.3, 2.1)) > 0.885) {
    vec2 jit = (hash22(id1) - 0.5) * 0.58;
    float rad = mix(0.035, 0.14, hash21(id1 + vec2(3.1, 9.7)));
    dust += (1.0 - smoothstep(rad * 0.25, rad, length(f1 - jit))) * 0.62;
  }
  vec2 cell2 = px * 0.082;
  vec2 id2 = floor(cell2);
  vec2 f2 = fract(cell2) - 0.5;
  if (hash21(id2 + vec2(19.4, 41.2)) > 0.86) {
    vec2 jit = (hash22(id2 + vec2(1.7, 5.2)) - 0.5) * 0.60;
    float rad = mix(0.04, 0.15, hash21(id2 + vec2(8.2, 4.4)));
    dust += (1.0 - smoothstep(rad * 0.2, rad, length(f2 - jit))) * 0.52;
  }
  vec2 cell3 = px * 0.165;
  vec2 id3 = floor(cell3);
  vec2 f3 = fract(cell3) - 0.5;
  if (hash21(id3 + vec2(53.1, 12.8)) > 0.87) {
    vec2 jit = (hash22(id3 + vec2(9.1, 3.3)) - 0.5) * 0.55;
    dust += (1.0 - smoothstep(0.02, 0.13, length(f3 - jit))) * 0.34;
  }
  float sprayDist = length((b - vec2(0.02, -0.78)) * vec2(1.35, 0.90));
  float sprayMask = exp(-sprayDist * sprayDist * 5.2);
  vec2 sporeCell = b * 52.0;
  vec2 sId = floor(sporeCell);
  vec2 sF = fract(sporeCell) - 0.5;
  if (hash21(sId + vec2(11.2, 23.7)) > 0.66) {
    vec2 jit = (hash22(sId) - 0.5) * 0.62;
    float r = mix(0.05, 0.20, hash21(sId + vec2(5.4, 1.9)));
    dust += (1.0 - smoothstep(r * 0.1, r, length(sF - jit))) * sprayMask * 0.98;
  }
  vec2 uv = px / res;
  float edgeBias = smoothstep(0.12, 0.72, max(abs(uv.x - 0.5) * 1.35, abs(uv.y - 0.45) * 1.2));
  float cornerSplatter = exp(-dot(uv - vec2(0.86, 0.92), uv - vec2(0.86, 0.92)) * 24.0);
  return clamp(dust * (0.68 + 0.68 * edgeBias + cornerSplatter * 1.15), 0.0, 1.0);
}

vec4 evalDorsalBeetle(vec2 uv, vec4 rect, vec2 lightDir, float t) {
  if (rect.z <= 0.001 || rect.w <= 0.001) return vec4(0.0);
  vec2 local = (uv - rect.xy) / rect.zw;
  if (local.x < -0.05 || local.x > 1.05 || local.y < -0.05 || local.y > 1.05) return vec4(0.0);
  float aspect = (rect.z * uRes.x) / max(1.0, rect.w * uRes.y);
  vec2 p = (local - 0.5) * vec2(aspect, 1.0);
  float frameSd = sdRoundBox(p, vec2(aspect * 0.495, 0.495), 0.074);
  if (frameSd > 0.008) return vec4(0.0);
  float insideMask = 1.0 - smoothstep(-0.008, 0.004, frameSd);

  vec3 col = vec3(0.028, 0.012, 0.021);
  float gx = abs(fract(local.x * 10.0) - 0.5);
  float gy = abs(fract(local.y * 8.0) - 0.5);
  float gridMajor = max(
    1.0 - smoothstep(0.0, 0.032, abs(fract(local.x * 5.0) - 0.5)),
    1.0 - smoothstep(0.0, 0.032, abs(fract(local.y * 4.0) - 0.5))
  );
  float gridMinor = max(1.0 - smoothstep(0.0, 0.024, gx), 1.0 - smoothstep(0.0, 0.024, gy));
  col += vec3(0.55, 0.24, 0.34) * (gridMinor * 0.14 + gridMajor * 0.11);

  vec2 bp = vec2(p.x + 0.015, p.y);
  vec2 ap = vec2(bp.x, abs(bp.y));
  float elytraSd = (length((bp - vec2(0.10, 0.0)) / vec2(0.42, 0.345)) - 1.0) * 0.35;
  float proSd = (length((bp - vec2(-0.22, 0.0)) / vec2(0.245, 0.32)) - 1.0) * 0.28;
  float headSd = (length((bp - vec2(-0.44, 0.0)) / vec2(0.095, 0.13)) - 1.0) * 0.10;
  float bodySd = smin(smin(elytraSd, proSd, 0.065), headSd, 0.025);

  float leg1 = sdSegment(ap, vec2(-0.18, 0.28), vec2(-0.27, 0.42)) - 0.013;
  float leg2 = sdSegment(ap, vec2(0.02, 0.30), vec2(0.08, 0.42)) - 0.013;
  float leg3 = sdSegment(ap, vec2(0.25, 0.28), vec2(0.44, 0.37)) - 0.013;
  float leg4 = sdSegment(ap, vec2(0.42, 0.20), vec2(0.58, 0.25)) - 0.012;
  float dAnt1 = sdSegment(ap, vec2(-0.45, 0.06), vec2(-0.56, 0.16)) - 0.009;
  float dAnt2 = sdSegment(ap, vec2(-0.56, 0.16), vec2(-0.60, 0.30)) - 0.008;
  float legsMask = 1.0 - smoothstep(-0.004, 0.010, min(min(min(leg1, leg2), min(leg3, leg4)), min(dAnt1, dAnt2)));
  col = mix(col, vec3(0.36, 0.15, 0.28), legsMask * 0.85);

  float bodyMask = 1.0 - smoothstep(-0.004, 0.010, bodySd);
  if (bodyMask > 0.001) {
    float bodyNormX = clamp((bp.x + 0.46) / 0.96, 0.0, 1.0);
    float domeZ = sqrt(max(0.02, 1.0 - clamp(dot(bp / vec2(0.52, 0.35), bp / vec2(0.52, 0.35)), 0.0, 0.99)));
    vec3 N = normalize(vec3((bp.x - 0.02) * 1.4, bp.y * 2.1, domeZ * 0.95));
    float groove = 0.0;
    if (bp.x > -0.105) {
      float yWarp = bp.y * (1.0 + 0.28 * max(0.0, bp.x - 0.05));
      float stria = pow(0.5 + 0.5 * cos(yWarp * 76.0), 4.0);
      float bead = pow(0.5 + 0.5 * cos(bp.x * 68.0 + sin(bp.y * 22.0) * 0.7), 3.0);
      float elyArea = smoothstep(-0.10, 0.02, bp.x) * (1.0 - smoothstep(0.38, 0.51, bp.x));
      float pit = stria * bead * elyArea;
      groove = stria * elyArea * 0.32;
      float seam = exp(-abs(bp.y) * 85.0) * smoothstep(-0.09, -0.02, bp.x);
      N.y += sin(yWarp * 76.0) * 0.20 * elyArea;
      N.x += sin(bp.x * 68.0) * 0.14 * pit;
      N = normalize(N);
      groove = max(groove + pit * 0.52, seam * 0.85);
    }
    float proSeam = exp(-abs(bp.x + 0.09 + bp.y * bp.y * 0.38) * 62.0);
    float proRim = exp(-abs(proSd) * 42.0) * (1.0 - smoothstep(-0.12, 0.0, bp.x));
    float grain = fbm(bp * 46.0 + t * 0.015);
    float micro = fbm(bp * 110.0);
    vec3 L = normalize(vec3(-0.75 + lightDir.x * 0.22, -0.30 + lightDir.y * 0.22, 0.58));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diff = max(0.0, (dot(N, L) + 0.26) / 1.26);
    float spec = pow(max(0.0, dot(N, H)), 38.0);
    float fres = pow(1.0 - max(0.0, N.z), 3.0);
    float warmLeft = 1.0 - smoothstep(0.14, 0.72, bodyNormX);
    float val = diff * 0.54 + warmLeft * 0.26 - groove * 0.34 - proSeam * 0.34 - proRim * 0.18 + (grain - 0.5) * 0.14 + (micro - 0.5) * 0.08;
    vec3 bCol = mix(duotoneLUT(clamp(val, 0.12, 0.80)), vec3(0.78, 0.30, 0.30), warmLeft * diff * 0.44);
    bCol += vec3(0.92, 0.58, 0.62) * spec * 0.24 + vec3(0.88, 0.46, 0.56) * fres * 0.24;
    col = mix(col, bCol, bodyMask);
  }
  col *= (1.0 - exp(-max(0.0, bodySd) * 16.0) * 0.42 * (1.0 - bodyMask));
  col += vec3(0.55, 0.22, 0.32) * exp(-abs(frameSd) * 60.0) * 0.22;
  return vec4(col, insideMask);
}

vec4 evalMacroBeetle(vec2 b, vec2 lightDir, float t, float activeCallout, float clickPulse) {
  float breath = sin(t * 0.92) * 0.012;
  float bx = b.x;
  float by = b.y;
  vec2 ap = vec2(abs(bx), by);
  if (by < -1.16 || abs(bx) > 1.18) return vec4(0.0);

  vec2 proQ = (b - vec2(0.0, -0.02)) / vec2(0.655, 0.615);
  float proOuterSd = length(proQ) - 1.0;
  float proSd = max(proOuterSd, by - 0.56);
  float headWellSd = length((b - vec2(0.0, -0.05)) / vec2(0.365, 0.525)) - 1.0;
  float laceBand = smoothstep(0.0, 0.09, headWellSd) * (1.0 - smoothstep(-0.04, 0.01, proOuterSd));

  vec2 elQ = (ap - vec2(0.66, 0.24)) / vec2(0.295, 0.455);
  float cA = cos(0.20), sA = sin(0.20);
  vec2 elLocal = vec2(elQ.x * cA - elQ.y * sA, elQ.x * sA + elQ.y * cA);
  float elSd = (length(elLocal) - 1.0) * 0.30;

  vec2 p0 = vec2(0.075, -0.525);
  vec2 p1 = vec2(0.185, -0.605 - breath * 0.3);
  vec2 p2 = vec2(0.305, -0.665 - breath * 0.7);
  vec2 p3 = vec2(0.425, -0.715 - breath * 1.1);
  vec2 p4 = vec2(0.535, -0.768 - breath * 1.4);
  vec2 p5 = vec2(0.625, -0.848 - breath * 1.6);
  vec2 p6 = vec2(0.688, -0.922 - breath * 1.8);
  float tipDist = length((ap - p6) * vec2(1.1, 0.85));
  float tipFlare = sdSegment(ap, p4, p6) - mix(0.026, 0.056, clamp((ap.x - 0.50) / 0.16, 0.0, 1.0));
  float antSd = min(
    min(min(sdSegment(ap, p0, p1) - 0.022, sdSegment(ap, p1, p2) - 0.024), min(sdSegment(ap, p2, p3) - 0.025, sdSegment(ap, p3, p4) - 0.028)),
    min(min(sdSegment(ap, p4, p5) - 0.042, sdSegment(ap, p5, p6) - 0.036), tipFlare)
  );
  antSd += sin(ap.x * 78.0 + ap.y * 24.0) * 0.0045;
  float antParam = clamp((ap.x - 0.08) / 0.62, 0.0, 1.0);
  if (tipDist < 0.16) {
    antSd += (fbm(ap * vec2(42.0, 95.0) + t * 0.03) - 0.5) * 0.018 * smoothstep(0.45, 0.9, antParam);
  }

  vec2 eyeLocal = ap - vec2(0.156, -0.422);
  float ce = cos(0.24), se = sin(0.24);
  vec2 eRot = vec2(eyeLocal.x * ce - eyeLocal.y * se, eyeLocal.x * se + eyeLocal.y * ce);
  vec2 eyeQ = eRot / vec2(0.092, 0.146);
  float eyeSd = (length(eyeQ) - 1.0) * 0.11;

  vec2 mandQ = (b - vec2(0.0, -0.195)) / vec2(0.135, 0.092);
  float mandSd = (length(mandQ) - 1.0) * 0.10;
  float labrumArch = length((b - vec2(0.0, -0.242)) / vec2(0.115, 0.048)) - 1.0;

  float proMask = 1.0 - smoothstep(-0.008, 0.012, proSd);
  float elMask = 1.0 - smoothstep(-0.004, 0.008, elSd);
  float antMask = 1.0 - smoothstep(-0.004, 0.009, antSd);
  float eyeMask = 1.0 - smoothstep(-0.004, 0.006, eyeSd);
  if (max(max(proMask, elMask), antMask) < 0.002) return vec4(0.0);

  vec3 L = normalize(vec3(-0.34 + lightDir.x * 0.65, -0.58 + lightDir.y * 0.45, 0.74));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float causticWarp = fbm(b * 3.8 + vec2(t * 0.055, -t * 0.04));
  float caustic = pow(0.5 + 0.5 * sin(b.x * 7.5 + b.y * 4.5 + causticWarp * 5.2 + t * 0.28), 5.0);

  vec3 col = vec3(0.02, 0.008, 0.016);
  float alpha = 0.0;

  if (proMask > 0.002) {
    float rad = length(proQ);
    float domeZ = sqrt(max(0.02, 1.0 - min(0.99, rad * rad)));
    vec3 N = normalize(vec3(proQ.x * 0.85, proQ.y * 0.92, domeZ * 0.9));
    float micro = fbm(b * 24.0);
    float micro2 = fbm(b * 68.0 + vec2(4.2, 8.7));
    vec2 warp = vec2(fbm(b * 9.5) - 0.5, fbm(b * 9.5 + vec2(6.1, 2.9)) - 0.5);
    float radialAngle = atan(proQ.y, proQ.x);
    vec2 vorL = voronoi((vec2(radialAngle * 6.4, log(max(0.28, rad)) * 8.6) + warp * 0.42) * vec2(1.1, 1.05));
    vec2 vorM = voronoi(b * 22.0 + warp * 0.75 + vec2(2.1, 4.7));

    float outerFlange = smoothstep(0.50, 0.66, rad) * (1.0 - smoothstep(0.96, 1.02, rad));
    float midLace = smoothstep(0.43, 0.56, rad) * (1.0 - smoothstep(0.84, 0.95, rad));
    float pitRadL = mix(0.25, 0.36, micro);
    float pitL = (1.0 - smoothstep(pitRadL * 0.42, pitRadL, vorL.x)) * outerFlange;
    float pitRimL = exp(-abs(vorL.x - pitRadL * 0.98) * 14.0) * outerFlange;
    float pitM = (1.0 - smoothstep(0.11, 0.25, vorM.x)) * midLace;
    float poreDepth = clamp(pitL * 0.95 + pitM * 0.68, 0.0, 1.0);

    float headRidge = exp(-abs(bx) * 26.0) * smoothstep(-0.62, -0.35, by) * (1.0 - smoothstep(-0.30, -0.10, by));
    float fronsSlope = smoothstep(-0.56, -0.25, by) * exp(-abs(bx) * 6.5);
    float sternalFold = sin(ap.x * 11.0 - by * 9.5 + (micro - 0.5) * 1.6);
    float ventralZone = smoothstep(-0.12, 0.14, by) * (1.0 - smoothstep(0.35, 0.58, rad));

    N.x += (micro - 0.5) * 0.28 + (micro2 - 0.5) * 0.14 + (bx * 0.32) * headRidge + sign(bx) * sternalFold * 0.14 * ventralZone;
    N.y += (micro2 - 0.5) * 0.24 - 0.16 * fronsSlope + cos(by * 12.0) * 0.12 * ventralZone;
    N = normalize(N);

    float wrapDiff = max(0.0, (dot(N, L) + 0.38) / 1.38);
    float spec = pow(max(0.0, dot(N, H)), 22.0);
    float fres = pow(1.0 - max(0.0, N.z), 3.0);
    float headMask = 1.0 - smoothstep(-0.08, 0.06, headWellSd);
    float neckShadow = exp(-length((b - vec2(0.0, -0.16)) / vec2(0.24, 0.15)) * 2.2) * 0.44;
    float ventralCrease = exp(-abs(bx) * 22.0) * smoothstep(-0.05, 0.22, by) * 0.34 + max(0.0, -sternalFold) * 0.18 * ventralZone;
    float cheekDome = exp(-dot((ap - vec2(0.18, 0.04)) / vec2(0.16, 0.18), (ap - vec2(0.18, 0.04)) / vec2(0.16, 0.18)) * 2.6);

    float lum = 0.26 + wrapDiff * 0.46 + (micro - 0.5) * 0.22 + (micro2 - 0.5) * 0.12
              + headRidge * 0.24 + cheekDome * 0.14 - neckShadow * 0.30 - ventralCrease - (1.0 - headMask) * 0.08
              + caustic * 0.085 + (1.0 - smoothstep(0.0, 0.05, abs(proOuterSd))) * 0.15;

    vec3 pCol = duotoneLUT(clamp(lum, 0.08, 0.90));
    pCol = mix(pCol, mix(vec3(0.08, 0.03, 0.14), vec3(0.22, 0.09, 0.28), fres), clamp(poreDepth * 0.94, 0.0, 0.92));
    pCol += vec3(0.90, 0.52, 0.62) * pitRimL * (0.16 + wrapDiff * 0.18);
    pCol += vec3(0.96, 0.68, 0.75) * spec * (0.28 - poreDepth * 0.24) + vec3(0.88, 0.40, 0.54) * fres * 0.22;

    float pronHi = (abs(activeCallout - 4.0) < 0.2 ? 1.0 : 0.0) * laceBand;
    float vertHi = (abs(activeCallout - 2.0) < 0.2 ? 1.0 : 0.0) * exp(-dot(b - vec2(0.0, -0.52), b - vec2(0.0, -0.52)) * 28.0);
    pCol += vec3(0.98, 0.72, 0.80) * (pronHi * 0.22 + vertHi * 0.38);

    float laceAlpha = mix(1.0, max(0.45, 1.0 - pitL * 0.55), outerFlange * 0.6) * proMask;
    col = mix(col, pCol, laceAlpha);
    alpha = max(alpha, proMask);
  }

  if (elMask > 0.002) {
    float elZ = sqrt(max(0.04, 1.0 - min(0.98, dot(elLocal, elLocal))));
    float elMicro = fbm(b * 28.0 + vec2(1.3, 5.9));
    vec3 elN = normalize(vec3(elLocal.x * sign(bx) * 0.85 + (elMicro - 0.5) * 0.22, elLocal.y * 0.75, elZ));
    vec2 elWarp = vec2(fbm(b * 10.0) - 0.5, fbm(b * 10.0 + 3.7) - 0.5) * 0.65;
    vec2 elVor = voronoi(vec2(ap.x * 16.0, by * 13.0) + elWarp + vec2(3.4, 1.2));
    float elPitRad = mix(0.22, 0.34, elMicro);
    float elPit = 1.0 - smoothstep(elPitRad * 0.42, elPitRad, elVor.x);
    float elRim = exp(-abs(elVor.x - elPitRad * 0.96) * 14.0);
    float elDiff = max(0.0, (dot(elN, L) + 0.36) / 1.36);
    float elSpec = pow(max(0.0, dot(elN, H)), 20.0);
    vec3 eCol = duotoneLUT(clamp(0.34 + elDiff * 0.48 + (elMicro - 0.5) * 0.16 + caustic * 0.07, 0.12, 0.88));
    eCol = mix(eCol, vec3(0.10, 0.035, 0.16), elPit * 0.90);
    eCol += vec3(0.90, 0.54, 0.64) * elRim * 0.18 + vec3(0.96, 0.68, 0.74) * elSpec * 0.22;
    eCol += vec3(0.96, 0.65, 0.75) * (abs(activeCallout - 6.0) < 0.2 ? 0.22 : 0.0);
    eCol += vec3(0.94, 0.58, 0.68) * (1.0 - smoothstep(0.0, 0.025, abs(elSd))) * 0.26;
    col = mix(col, eCol, elMask);
    alpha = max(alpha, elMask);
  }

  float pincerSd = min(
    sdSegment(ap, vec2(0.125, -0.215), vec2(0.022, -0.178)) - 0.032,
    sdSegment(ap, vec2(0.095, -0.155), vec2(0.018, -0.152)) - 0.024
  );
  float mandCavityMask = 1.0 - smoothstep(-0.008, 0.018, mandSd);
  float pincerMask = 1.0 - smoothstep(-0.004, 0.010, pincerSd);
  if (mandCavityMask > 0.002 && proMask > 0.01) {
    float mGrain = fbm(b * 44.0);
    float mZ = sqrt(max(0.02, 1.0 - min(0.98, dot(mandQ, mandQ))));
    vec3 mN = normalize(vec3(mandQ.x * 0.75 + (mGrain - 0.5) * 0.35, -mandQ.y * 0.85, mZ));
    float mDiff = max(0.0, (dot(mN, L) + 0.22) / 1.22);
    float lipRim = exp(-abs(labrumArch) * 16.0) * smoothstep(-0.29, -0.21, by);
    float buccalCleft = exp(-abs(bx) * 52.0) * smoothstep(-0.23, -0.17, by) * (1.0 - smoothstep(-0.14, -0.11, by));
    float socketDark = exp(-dot((b - vec2(0.0, -0.185)) / vec2(0.11, 0.06), (b - vec2(0.0, -0.185)) / vec2(0.11, 0.06)) * 1.8);
    vec3 mCol = duotoneLUT(clamp(0.18 + mDiff * 0.22 + (mGrain - 0.5) * 0.14 - socketDark * 0.16, 0.06, 0.52));
    float pincerLum = clamp(0.32 + mDiff * 0.36 + (mGrain - 0.5) * 0.16 - buccalCleft * 0.28, 0.10, 0.72);
    mCol = mix(mCol, duotoneLUT(pincerLum), pincerMask * 0.85);
    mCol += vec3(0.90, 0.54, 0.64) * lipRim * 0.36;
    mCol *= (1.0 - buccalCleft * 0.55);
    mCol += vec3(0.98, 0.68, 0.78) * (abs(activeCallout - 5.0) < 0.2 ? 0.34 : 0.0);
    col = mix(col, mCol, mandCavityMask * 0.88);
  }

  if (eyeMask > 0.002) {
    float eyeZ = sqrt(max(0.01, 1.0 - min(0.99, dot(eyeQ, eyeQ))));
    vec3 eN = normalize(vec3(eyeQ.x * sign(bx) * 0.9, eyeQ.y * 0.85, eyeZ * 0.92));
    vec2 hex = hexDist(eRot * 88.0);
    float facetDome = 1.0 - smoothstep(0.0, 0.46, hex.x);
    float facetLine = 1.0 - smoothstep(0.02, 0.11, hex.y);
    eN = normalize(eN + vec3(sin(eRot.x * 260.0), cos(eRot.y * 260.0), 0.0) * 0.16);
    float eDiff = max(0.0, dot(eN, L));
    float eSpec = pow(max(0.0, dot(eN, H)), 48.0);
    float eFres = pow(1.0 - max(0.0, eN.z), 2.5);
    float facetGlint = pow(max(0.0, facetDome), 3.0) * (0.25 + 0.75 * eDiff) * (1.0 + clickPulse * 1.4);
    vec3 eyeCol = mix(vec3(0.08, 0.04, 0.16), vec3(0.24, 0.11, 0.30), eDiff * 0.85 + eFres * 0.45);
    eyeCol = mix(eyeCol, vec3(0.92, 0.62, 0.76), facetGlint * 0.34);
    eyeCol *= mix(0.68, 1.15, facetDome);
    eyeCol += vec3(0.55, 0.25, 0.42) * facetLine * 0.12 + vec3(1.0, 0.82, 0.88) * eSpec * 0.92 + vec3(0.94, 0.60, 0.72) * eFres * 0.40;
    eyeCol += vec3(0.98, 0.74, 0.86) * (abs(activeCallout - 1.0) < 0.2 ? 0.28 : 0.0);
    col = mix(col, eyeCol, eyeMask);
    alpha = max(alpha, eyeMask);
  }

  if (antMask > 0.002) {
    float antNoise = fbm(ap * vec2(52.0, 32.0));
    float antSeg = 0.5 + 0.5 * sin(antParam * 26.0);
    float antEdge = 1.0 - smoothstep(0.0, 0.015, abs(antSd));
    vec3 aCol = duotoneLUT(clamp(0.45 + 0.32 * antNoise + 0.22 * antSeg - 0.18 * (1.0 - antParam), 0.18, 0.96));
    aCol = mix(aCol, vec3(0.96, 0.66, 0.74), antEdge * 0.42 + smoothstep(0.65, 1.0, antParam) * 0.18);
    aCol *= mix(0.68, 1.12, smoothstep(0.25, 0.85, antNoise + (1.0 - antParam) * 0.35));
    aCol += vec3(0.98, 0.74, 0.84) * (abs(activeCallout - 3.0) < 0.2 ? 0.32 : 0.0);
    col = mix(col, aCol, antMask);
    alpha = max(alpha, antMask);
  }

  return vec4(col, alpha);
}

vec3 evalScene(vec2 uv) {
  vec2 res = uRes.xy;
  vec2 px = uv * res;
  float aspect = res.x / max(1.0, res.y);
  bool isMobile = aspect < 0.85;
  float t = uRes.w;
  float scroll = uExtra.z;
  float rem = mod(uExtra.w, 100.0);
  bool reduced = rem >= 16.0;
  float activeCallout = rem - (reduced ? 16.0 : 0.0);
  float animT = reduced ? 12.0 : t;
  vec2 lightDir = vec2((uPointer.x - 0.5) * 0.85, (uPointer.y - 0.45) * 0.85);

  float cx = res.x * 0.5;
  float cy = res.y * (isMobile ? 0.845 : 0.895) + scroll * res.y * 0.055;
  float unit = isMobile ? min(res.x * 0.54, res.y * 0.38) : min(res.x * 0.255, res.y * 0.375);
  vec2 b = (px - vec2(cx, cy)) / max(1.0, unit);

  vec3 col = vec3(0.020, 0.008, 0.016);
  float bgGlowDist = length((uv - vec2(0.50, 0.78)) * vec2(1.15, 1.35));
  col += vec3(0.088, 0.022, 0.044) * exp(-bgGlowDist * bgGlowDist * 5.0);
  float topWash = exp(-dot((uv - vec2(0.34, 0.24)) * vec2(1.2, 1.9), (uv - vec2(0.34, 0.24)) * vec2(1.2, 1.9)) * 4.5);
  col += vec3(0.042, 0.012, 0.024) * topWash;
  float lampDist = length((uv - uPointer.xy) * vec2(aspect, 1.0));
  col += vec3(0.036, 0.011, 0.022) * exp(-lampDist * lampDist * 9.0);

  col += vec3(0.74, 0.30, 0.40) * pigmentSplatter(px, res, b) * 0.78;
  vec4 dorsal = evalDorsalBeetle(uv, uDorsal, lightDir, animT);
  col = mix(col, dorsal.rgb, dorsal.a);
  vec4 beetle = evalMacroBeetle(b, lightDir, animT, activeCallout, uState.z);
  col = mix(col, beetle.rgb, beetle.a);

  if (uState.z > 0.005) {
    float ringR = 0.045 + uState.w * 0.42;
    float dClick = length((uv - uExtra.xy) * vec2(aspect, 1.0));
    col += vec3(0.97, 0.66, 0.76) * exp(-abs(dClick - ringR) * 85.0) * uState.z * 0.68;
    col += vec3(0.56, 0.90, 0.92) * exp(-abs(dClick - ringR * 0.68) * 120.0) * uState.z * 0.16;
  }

  col *= (1.0 - dot(uv - 0.5, uv - 0.5) * 0.42);
  float grainTick = floor(animT * 12.0);
  col += (hash21(floor(px / max(1.0, uRes.z)) + vec2(grainTick * 17.3, grainTick * 43.1)) - 0.5) * 0.018;
  return max(col, vec3(0.0));
}

void main() {
  vec2 res = max(uRes.xy, vec2(1.0));
  vec2 pos = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 uv = pos / res;
  vec3 col = vec3(0.0);
  bool needBase = true;

  float loupeAlpha = uState.y;
  float loupeR = uLens.z;
  float zoom = uLens.w;
  if (loupeAlpha > 0.005 && loupeR > 4.0) {
    vec2 centerPx = uLens.xy * res;
    vec2 delta = pos - centerPx;
    vec2 vel = uPointer.zw;
    float spd = min(1.0, uState.x * 0.45);
    if (spd > 0.02) {
      vec2 vDir = vel / max(length(vel), 1e-4);
      float along = dot(delta, vDir);
      vec2 perp = delta - vDir * along;
      delta = vDir * (along / (1.0 + spd * 0.055)) + perp * (1.0 + spd * 0.03);
    }
    float dist = length(delta);
    float r = dist / loupeR;
    if (r < 0.985 && loupeAlpha > 0.995) {
      needBase = false;
    }
    if (needBase) {
      col = evalScene(uv);
      float shadowD = length(pos - (centerPx + vec2(0.0, loupeR * 0.14))) / loupeR;
      col *= (1.0 - (1.0 - smoothstep(0.92, 1.30, shadowD)) * 0.42 * loupeAlpha * smoothstep(0.96, 1.0, r));
    }

    if (r < 1.015) {
      float aaMask = (1.0 - smoothstep(0.985, 1.006, r)) * loupeAlpha;
      float r2 = clamp(r * r, 0.0, 1.0);
      vec3 nl = vec3(delta / max(loupeR, 1.0), sqrt(max(0.0, 1.0 - r2)));
      float magBlend = mix(1.0 / max(zoom, 0.85), 1.0, pow(max(r2, 1e-5), 1.9));
      vec2 radialNorm = dist < 0.001 ? vec2(0.0) : delta / max(dist, 1e-4);
      vec2 baseOff = delta * magBlend - radialNorm * (pow(max(r, 1e-5), 3.2) * (loupeR * 0.105));
      float dispStrength = (0.018 + spd * 0.022 + uState.z * 0.028) * pow(max(r, 1e-5), 2.5) * loupeR;

      vec3 glassCol = evalScene(clamp((centerPx + baseOff) / res, 0.0, 1.0));
      if (dispStrength > 0.65) {
        glassCol.r = evalScene(clamp((centerPx + baseOff - radialNorm * dispStrength * 0.95) / res, 0.0, 1.0)).r;
        glassCol.b = evalScene(clamp((centerPx + baseOff + radialNorm * dispStrength * 1.15) / res, 0.0, 1.0)).b;
      }
      glassCol = (glassCol * 1.07 + vec3(0.018, 0.010, 0.016)) * (1.0 - smoothstep(0.76, 0.995, r) * 0.24);
      float rimBand = smoothstep(0.87, 0.985, r) * (1.0 - smoothstep(0.992, 1.01, r));
      float rimAngle = atan(nl.y, nl.x);
      glassCol += vec3(0.561, 0.902, 0.925) * smoothstep(-0.3, 0.9, cos(rimAngle + 2.25)) * smoothstep(0.90, 0.985, r) * 0.34;
      glassCol += vec3(0.96, 0.64, 0.72) * smoothstep(-0.3, 0.9, cos(rimAngle - 0.85)) * smoothstep(0.89, 0.988, r) * 0.42;
      vec2 specDir = normalize(vec2(-0.58, -0.78));
      float arc1 = smoothstep(0.68, 0.96, dot(normalize(nl.xy + 1e-5), specDir)) * smoothstep(0.70, 0.84, r) * (1.0 - smoothstep(0.88, 0.96, r));
      float arc2 = smoothstep(0.80, 0.98, dot(normalize(nl.xy + 1e-5), -specDir)) * smoothstep(0.76, 0.90, r) * (1.0 - smoothstep(0.92, 0.98, r));
      glassCol += vec3(1.0, 0.93, 0.96) * arc1 * 0.56 + vec3(0.96, 0.72, 0.80) * arc2 * 0.24;
      float bevel = smoothstep(0.958, 0.982, r) * (1.0 - smoothstep(0.988, 1.005, r));
      glassCol += vec3(0.97, 0.84, 0.88) * (bevel * 0.52 + rimBand * 0.14);
      col = needBase ? mix(col, glassCol, aaMask) : glassCol;
    }
  } else {
    col = evalScene(uv);
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

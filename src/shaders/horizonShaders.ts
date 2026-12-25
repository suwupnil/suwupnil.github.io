export type RendererBackend = 'webgpu' | 'webgl2' | 'canvas2d';

export interface HorizonUniformState {
  width: number;
  height: number;
  dpr: number;
  time: number;
  scroll: number;
  mouseX: number;
  mouseY: number;
  intro: number;
  flare: number;
  reducedMotion: boolean;
}

/** 3 × vec4f = 48 bytes, tightly 16-byte aligned across all WebGPU backends. */
export const UNIFORM_BUFFER_BYTE_SIZE = 48;

export const HORIZON_WGSL = /* wgsl */ `
struct Uniforms {
  res_time_scroll: vec4f,   // xy = pixel resolution, z = time (s), w = scroll (vh units)
  mouse_intro_flare: vec4f, // xy = mouse (0..1, top-left origin), z = intro (0..1), w = flare pulse
  meta: vec4f,              // x = dpr, y = reducedMotion (0/1), zw = reserved
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VertexOut {
  @builtin(position) pos: vec4f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0),
  );
  var out: VertexOut;
  out.pos = vec4f(positions[vid], 0.0, 1.0);
  return out;
}

fn sat(x: f32) -> f32 {
  return clamp(x, 0.0, 1.0);
}

fn hash21(p_in: vec2f) -> f32 {
  var p = fract(p_in * vec2f(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn hash22(p: vec2f) -> vec2f {
  let a = vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)));
  return fract(sin(a) * 43758.5453123);
}

fn vnoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}

fn fbm3(p_in: vec2f) -> f32 {
  var p = p_in;
  var sum = 0.0;
  var amp = 0.52;
  let rot = mat2x2f(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 3; i = i + 1) {
    sum += amp * vnoise(p);
    p = rot * p * 2.07 + vec2f(17.1, 31.7);
    amp *= 0.49;
  }
  return sum;
}

fn bayer4(cell: vec2f) -> f32 {
  let x = u32(max(cell.x, 0.0)) & 3u;
  let y = u32(max(cell.y, 0.0)) & 3u;
  let q0 = x ^ y;
  let v = ((q0 & 1u) << 3u) | ((y & 1u) << 2u) | (q0 & 2u) | ((y & 2u) >> 1u);
  return (f32(v) + 0.5) / 16.0;
}

// 4-bit halftone dot matrix softening for risograph print look.
fn halftoneDot(px: vec2f, cellSize: f32, coverage: f32) -> f32 {
  let cell = floor(px / cellSize);
  let f = fract(px / cellSize) - 0.5;
  let b = bayer4(cell);
  // Blend Bayer matrix ordering with circular dot screen.
  let dist = length(f) * 1.4142135;
  let thresh = mix(b, dist, 0.32);
  return smoothstep(thresh - 0.14, thresh + 0.14, coverage);
}

// Ray-sphere intersection returning near/far hit distances; x < 0 on miss.
fn intersectSphere(ro: vec3f, rd: vec3f, r: f32) -> vec2f {
  let b = dot(ro, rd);
  let c = dot(ro, ro) - r * r;
  let h = b * b - c;
  if (h < 0.0) {
    return vec2f(-1.0, -1.0);
  }
  let sq = sqrt(h);
  return vec2f(-b - sq, -b + sq);
}

fn solarPlane(
  uv: vec2f,
  aspect: f32,
  px: vec2f,
  cellSize: f32,
  mouse: vec2f,
  time: f32,
  horizonY: f32,
  flare: f32
) -> vec3f {
  // Warm risograph amber paper palette (matches Pinterest split poster).
  let paperHi = vec3f(0.973, 0.769, 0.482);   // #F8C47B
  let paperMid = vec3f(0.949, 0.600, 0.271);  // #F29945
  let paperDeep = vec3f(0.898, 0.455, 0.157); // #E57428
  let plumInk = vec3f(0.035, 0.020, 0.031);   // #090508
  let plumMid = vec3f(0.353, 0.090, 0.243);   // #5A173E
  let orchidInk = vec3f(0.592, 0.188, 0.341); // #973057

  // Shift texture vertically with horizon so paper & planet ride upward on scroll.
  let shiftY = uv.y - (horizonY - 0.50);
  let p = vec2f((uv.x - 0.5) * aspect, shiftY - 0.25);

  // Subtle paper fiber gradient: brighter top-center/right, warmer near edges & planet.
  let paperNoise = fbm3(vec2f(uv.x * aspect * 7.5, shiftY * 7.5) + vec2f(time * 0.008, 0.0));
  let coarseGrain = vnoise(vec2f(uv.x * aspect * 32.0, shiftY * 32.0));
  let vignette = length(vec2f((uv.x - 0.58) * 1.15, (shiftY - 0.14) * 1.55));
  var grad = sat(0.28 + vignette * 0.42 + (paperNoise - 0.5) * 0.34 + (shiftY / 0.50) * 0.16);
  // Warm glow near left edge behind Saturn & calmer bright center-right for hero text.
  let lwX = max(uv.x - 0.04, 0.0) * 3.1;
  let lwY = (shiftY - 0.22) * 3.0;
  let leftWarm = exp(-(lwX * lwX) - (lwY * lwY));
  grad = sat(grad + leftWarm * 0.22);

  var col = mix(paperHi, paperMid, smoothstep(0.05, 0.65, grad));
  col = mix(col, paperDeep, smoothstep(0.55, 1.05, grad));

  // Crisp 4x4 Bayer risograph paper texture overlay.
  let b = bayer4(floor(px / cellSize));
  let paperDither = smoothstep(0.0, 1.0, (grad * 0.72 + (coarseGrain - 0.5) * 0.34) + (b - 0.5) * 0.36);
  col = mix(col * 0.94 + paperHi * 0.06, mix(paperMid, paperDeep, 0.58), paperDither * 0.32);

  // Subtle upper-left magenta print bleed like real risograph overprint.
  let bleedDist = length(vec2f((uv.x - 0.11) * aspect, (shiftY - 0.10)));
  let bleedMask = (1.0 - smoothstep(0.06, 0.44, bleedDist)) * (0.28 + 0.16 * paperNoise);
  let bleedDot = halftoneDot(px, cellSize, bleedMask * 0.78);
  col = mix(col, orchidInk, bleedDot * 0.38);

  // --- 3D Ray-Sphere Saturn with Tilted Ring Plane & Ring Shadow ---
  let isWide = smoothstep(0.75, 1.35, aspect);
  let planetScreenX = mix(0.28, 0.21, isWide);
  let planetScreenY = mix(0.24, 0.24, isWide);
  let planetRadius = mix(0.125, 0.175, isWide);

  // Mouse parallax gently rotates camera target.
  let par = (mouse - 0.5) * vec2f(0.045, 0.028);
  let pCenter = vec2f((planetScreenX - 0.5) * aspect, planetScreenY - 0.25);
  let localP = (p - pCenter) + par;

  // Tilt planet + ring system diagonally (~-15 deg roll, viewed from slightly above ring plane).
  let roll = -0.26 + (mouse.x - 0.5) * 0.05;
  let cr = cos(roll);
  let sr = sin(roll);
  let pitch = -0.34 + (mouse.y - 0.5) * 0.07;
  let cp = cos(pitch);
  let sp = sin(pitch);

  // Camera rays in orthographic-ish telephoto perspective so rings look sculptural.
  let camZ = 4.2;
  let ro0 = vec3f(localP.x, -localP.y, camZ);
  let rd0 = normalize(vec3f(localP.x * 0.11, -localP.y * 0.11, -1.0));

  // Rotate into planet's local frame (roll around Z, then pitch around X).
  let roR = vec3f(ro0.x * cr - ro0.y * sr, ro0.x * sr + ro0.y * cr, ro0.z);
  let rdR = vec3f(rd0.x * cr - rd0.y * sr, rd0.x * sr + rd0.y * cr, rd0.z);

  let ro = vec3f(roR.x, roR.y * cp - roR.z * sp, roR.y * sp + roR.z * cp);
  let rd = vec3f(rdR.x, rdR.y * cp - rdR.z * sp, rdR.y * sp + rdR.z * cp);

  // Directional sunlight from lower-left-front with subtle pointer rim shift.
  let lightDir0 = normalize(vec3f(-0.78 + (mouse.x - 0.5) * 0.22, -0.36 - (mouse.y - 0.5) * 0.15, 0.52));
  let lightR = vec3f(lightDir0.x * cr - lightDir0.y * sr, lightDir0.x * sr + lightDir0.y * cr, lightDir0.z);
  let lightDir = normalize(vec3f(lightR.x, lightR.y * cp - lightR.z * sp, lightR.y * sp + lightR.z * cp));

  let sphereHit = intersectSphere(ro, rd, planetRadius);
  let hasSphere = sphereHit.x > 0.0;

  // Ring plane y = 0 in planet-local coordinates.
  var tRing = -1.0;
  if (abs(rd.y) > 0.0001) {
    let tr = -ro.y / rd.y;
    if (tr > 0.0) {
      tRing = tr;
    }
  }
  let ringIn = planetRadius * 1.28;
  let ringOut = planetRadius * 2.48;
  var hasRing = false;
  var ringR = 0.0;
  var ringBand = 0.0;
  var ringNorm = 0.0;
  var ringShadow = 1.0;
  var ringHitPos = vec3f(0.0);

  if (tRing > 0.0) {
    ringHitPos = ro + rd * tRing;
    ringR = length(ringHitPos.xz);
    if (ringR > ringIn && ringR < ringOut) {
      hasRing = true;
      ringNorm = (ringR - ringIn) / (ringOut - ringIn);
      // Bold Cassini gap cutting cleanly to paper sky + crisp Encke division.
      let cassini = smoothstep(0.032, 0.068, abs(ringNorm - 0.60));
      let encke = 0.35 + 0.65 * smoothstep(0.010, 0.028, abs(ringNorm - 0.85));
      let ringlets = 0.84 + 0.16 * sin(ringNorm * 42.0 + time * 0.06);
      let edgeFade = smoothstep(0.0, 0.045, ringNorm) * (1.0 - smoothstep(0.94, 1.0, ringNorm));
      ringBand = sat(ringlets * cassini * encke * edgeFade);
      // Planet shadow cast onto rings.
      let ps = intersectSphere(ringHitPos + lightDir * 0.002, lightDir, planetRadius);
      if (ps.x > 0.0) {
        ringShadow = 0.12;
      }
    }
  }

  // Atmospheric soft solar halo behind planet.
  let planetHalo = exp(-max(length(localP) - planetRadius * 0.9, 0.0) * 11.0);
  col = mix(col, paperHi, planetHalo * 0.22);

  // Determine front/back ordering between sphere and ring.
  let ringInFront = hasRing && (!hasSphere || tRing < sphereHit.x);
  let ringBehind = hasRing && hasSphere && tRing > sphereHit.x;

  // 1) Ring behind planet (bold plum-black & orchid halftone silhouette)
  if (ringBehind && ringBand > 0.02) {
    let ang = atan2(ringHitPos.z, ringHitPos.x);
    let swirl = 0.5 + 0.5 * sin(ang * 2.0 + time * 0.08);
    let shadowSide = smoothstep(-ringOut * 0.55, ringOut * 0.45, ringHitPos.x);
    let density = ringBand * (0.76 + 0.24 * shadowSide + (1.0 - ringShadow) * 0.22);
    let rDot = halftoneDot(px, cellSize, density * 1.05);
    let rSolid = smoothstep(0.58, 0.88, density);
    var rInk = mix(orchidInk, plumMid, smoothstep(0.15, 0.72, shadowSide + swirl * 0.18));
    rInk = mix(rInk, plumInk, smoothstep(0.45, 0.92, shadowSide + (1.0 - ringShadow) * 0.5));
    col = mix(col, rInk, max(rDot * 0.92, rSolid * 0.88) * sat(ringBand * 1.3));
  }

  // 2) Planet body
  if (hasSphere) {
    let hitPos = ro + rd * sphereHit.x;
    let n = normalize(hitPos);
    let ndl = dot(n, lightDir);
    let viewDot = sat(dot(n, -rd));

    // Faint gas-giant latitude bands.
    let lat = n.y * 12.0 + vnoise(vec2f(atan2(n.z, n.x) * 2.5, n.y * 5.0)) * 0.75;
    let band = 0.5 + 0.5 * sin(lat + time * 0.05);

    // Subtle soft shadow band cast by rings across the planet surface.
    var pRingShadow = 1.0;
    if (abs(lightDir.y) > 0.001) {
      let trs = -hitPos.y / lightDir.y;
      if (trs > 0.0) {
        let sPos = hitPos + lightDir * trs;
        let srLen = length(sPos.xz);
        if (srLen > ringIn && srLen < ringOut) {
          let srn = (srLen - ringIn) / (ringOut - ringIn);
          let scassini = smoothstep(0.03, 0.065, abs(srn - 0.60));
          pRingShadow = mix(1.0, 0.34, scassini * smoothstep(0.0, 0.06, srn) * (1.0 - smoothstep(0.92, 1.0, srn)));
        }
      }
    }

    let direct = sat(ndl * 1.16 + 0.06) * pRingShadow;
    let lit = direct * (0.84 + 0.16 * band);
    let rimBase = 1.0 - viewDot;
    let rim = (rimBase * rimBase * rimBase) * (0.45 + 0.55 * flare) * sat(-ndl + 0.45);

    // Bold risograph tonal ramp: Cream highlight -> Amber -> Orchid halftone -> Deep plum-black.
    let darkAmount = sat(1.0 - lit * 1.10);
    let dotScreen = halftoneDot(px, cellSize, smoothstep(0.06, 0.94, darkAmount) * 1.14);
    let fineShadow = smoothstep(0.56, 0.85, darkAmount);

    var pCol = mix(paperHi, paperMid, smoothstep(0.52, 0.95, 1.0 - lit) * 0.72);
    let inkTone = mix(orchidInk, plumMid, smoothstep(0.22, 0.64, darkAmount));
    let deepTone = mix(plumMid, plumInk, smoothstep(0.48, 0.86, darkAmount));
    pCol = mix(pCol, inkTone, dotScreen * 0.90);
    pCol = mix(pCol, deepTone, fineShadow * 0.97);

    // Subtle pointer-reactive amber rim highlight on the shadow side.
    pCol = mix(pCol, paperHi, rim * 0.62);

    // Crisp anti-aliased limb edge against bright paper.
    let edge = smoothstep(0.0, 0.09, viewDot);
    col = mix(col, pCol, edge);
  }

  // 3) Ring passing in front of planet (unmistakable dark plum & orchid band + Cassini gap)
  if (ringInFront && ringBand > 0.02) {
    let acrossX = smoothstep(-ringOut * 0.82, ringOut * 0.48, ringHitPos.x);
    let inShadow = 1.0 - ringShadow;
    // Dramatic contrast: plum-black on shadowed right & outer A-ring, orchid-magenta midtones,
    // plus a razor-thin warm amber highlight filament along the sunlit inner B-ring rim.
    let inkCoverage = sat(ringBand * (0.72 + 0.28 * acrossX + 0.22 * inShadow));
    let frontDot = halftoneDot(px, cellSize, inkCoverage * 1.12);
    let frontSolid = smoothstep(0.52, 0.88, ringBand * (0.68 + 0.32 * acrossX + 0.25 * inShadow));

    var rCol = mix(orchidInk, plumMid, smoothstep(0.10, 0.66, acrossX + inShadow * 0.45));
    rCol = mix(rCol, plumInk, smoothstep(0.42, 0.90, acrossX + (1.0 - ringNorm) * 0.14 + inShadow * 0.55));
    let sunlitRim = (1.0 - acrossX) * exp(-abs(ringNorm - 0.16) * 20.0) * ringShadow;
    rCol = mix(rCol, paperHi, sunlitRim * 0.68);
    // Crisp high-contrast inner/outer ring rim accent
    let ringMask = sat(max(frontDot * 0.94, frontSolid * 0.90) * smoothstep(0.04, 0.28, ringBand));
    col = mix(col, rCol, ringMask);
  }

  return col;
}

fn obsidianPlane(
  uv: vec2f,
  aspect: f32,
  px: vec2f,
  cellSize: f32,
  mouse: vec2f,
  time: f32,
  horizonY: f32,
  scroll: f32,
  flare: f32
) -> vec3f {
  let voidCol = vec3f(0.024, 0.012, 0.027);   // #060307
  let plumDeep = vec3f(0.353, 0.090, 0.243);  // #5A173E
  let magenta = vec3f(0.592, 0.188, 0.341);   // #973057
  let orchid = vec3f(0.788, 0.318, 0.525);    // #C95186
  let rose = vec3f(0.898, 0.549, 0.702);      // #E58CB3
  let amberCore = vec3f(0.973, 0.769, 0.482); // #F8C47B
  let amberMid = vec3f(0.949, 0.600, 0.271);  // #F29945

  // Coordinate relative to horizon so cosmos drifts naturally as you scroll.
  let localY = (uv.y - horizonY);
  let driftY = localY + scroll * 0.22;
  let par = (mouse - 0.5) * vec2f(0.024, 0.016);
  let q = vec2f((uv.x - 0.5) * aspect, driftY - 0.24) - par;

  // --- 3-octave domain-warped FBM swirling nebula ---
  let tSlow = time * 0.042;
  let warp1 = vec2f(
    fbm3(q * 2.55 + vec2f(tSlow, -tSlow * 0.7)),
    fbm3(q * 2.55 + vec2f(4.2 - tSlow * 0.5, 1.9 + tSlow * 0.4))
  );
  let warp2 = vec2f(
    fbm3(q * 3.1 + warp1 * 1.45 + vec2f(1.7, 8.3)),
    fbm3(q * 3.1 + warp1 * 1.45 + vec2f(6.1, -2.4))
  );
  let nBase = fbm3(q * 2.85 + warp2 * 1.35);

  // Sculpted diagonal accretion spine shifted slightly right on portrait so contact CTA stays crisp.
  let isWideObs = smoothstep(0.65, 1.15, aspect);
  let flareAnchorX = mix(0.79, 0.71, isWideObs);
  let flarePos = vec2f((flareAnchorX - 0.5) * aspect, 0.30);
  let dFlare = q - flarePos;
  let ang = 1.24; // ~71 deg rising slash
  let rotFlare = vec2f(
    dFlare.x * cos(ang) + dFlare.y * sin(ang),
    -dFlare.x * sin(ang) + dFlare.y * cos(ang)
  );
  let rLen = max(abs(rotFlare.x) - 0.02, 0.0) * 2.35;
  let ridge = exp(-abs(rotFlare.y + (warp1.x - 0.5) * 0.14) * 16.0) *
              exp(-(rLen * rLen));

  // Sweeping orchid wisps concentrated right-of-center + softer tendrils leftward.
  let rsDist = max(length((q - vec2f(0.18 * aspect, 0.08)) * vec2f(1.05, 1.35)), 0.0001);
  let rightSwirl = exp(-pow(rsDist, 1.6) * 2.6);
  let frX = abs(uv.x - 0.90) * 5.2;
  let farRightEcho = exp(-(frX * frX)) * smoothstep(0.02, 0.48, localY);
  let scrollCalm = mix(1.0, 0.42, smoothstep(0.4, 1.6, scroll));

  // Calm lower-left safe zone on portrait so mobile contact: sw@pnil.me stays ultra-readable.
  let safeZone = mix(
    mix(0.30, 1.0, smoothstep(0.15, 0.78, uv.x) + (1.0 - smoothstep(0.62, 0.88, uv.y))),
    1.0,
    isWideObs
  );

  let filament = pow(max(sat(nBase * 1.22 - 0.18), 0.0001), 1.9);
  var nebDensity = (filament * (0.28 + rightSwirl * 0.92 + farRightEcho * 0.55) + ridge * 0.90) * scrollCalm;
  // Extra delicate edge wisps across lower void so below-the-fold sections shimmer gently.
  let deepField = fbm3(q * 1.9 + warp1 * 0.9 + vec2f(11.3, 4.7));
  nebDensity = max(nebDensity, pow(max(sat(deepField - 0.32), 0.0001), 2.1) * 0.52 * mix(1.0, 0.55, smoothstep(0.6, 2.0, scroll)));
  nebDensity *= sat(safeZone);

  // True 4x4 Bayer halftone dithering on the nebula (finer dots on portrait viewports).
  let obsCell = clamp(floor(mix(1.8, 2.4, isWideObs) * (cellSize / 2.6) + 0.5), 1.5, 4.0);
  let b = bayer4(floor(px / obsCell));
  let ditherVal = nebDensity + (b - 0.5) * mix(0.28, 0.34, isWideObs);
  var col = voidCol;
  col = mix(col, plumDeep, smoothstep(0.12, 0.30, ditherVal) * 0.92);
  col = mix(col, magenta, smoothstep(0.32, 0.54, ditherVal) * 0.95);
  col = mix(col, orchid, smoothstep(0.54, 0.78, ditherVal) * 0.95);
  col = mix(col, rose, smoothstep(0.78, 1.02, ditherVal) * 0.88);

  // Subtle incandescent amber dust along the central accretion spine.
  let spineWarm = ridge * smoothstep(0.35, 0.92, ditherVal) * sat(safeZone);
  col = mix(col, amberMid, spineWarm * mix(0.45, 0.65, isWideObs));

  // --- Drifting twinkling crisp starfield ---
  for (var layer = 0; layer < 2; layer = layer + 1) {
    let scale = select(46.0, 84.0, layer == 1);
    let sp = vec2f(uv.x * aspect, uv.y + scroll * (0.14 + f32(layer) * 0.08)) * scale;
    let sc = floor(sp);
    let sf = fract(sp) - 0.5;
    let rnd = hash22(sc + vec2f(f32(layer) * 37.0, 13.7));
    if (rnd.x > 0.86) {
      let off = (rnd - 0.5) * 0.62;
      let d = length(sf - off);
      let twinkle = 0.55 + 0.45 * sin(time * (1.2 + rnd.y * 2.4) + rnd.x * 41.0);
      let rad = select(0.085, 0.065, layer == 1);
      let starMask = (1.0 - smoothstep(0.0, rad, d)) * twinkle;
      let starCol = mix(rose, amberCore, fract(rnd.x * 13.7));
      col += starCol * starMask * select(0.75, 0.52, layer == 1);
    }
  }

  // --- Piercing warm-amber 4-point diffraction star flare ---
  let flareIntensity = (mix(0.78, 1.0, isWideObs) + flare * 1.15) * mix(1.0, 0.25, smoothstep(0.25, 1.35, scroll));
  let fp = vec2f((uv.x - flareAnchorX) * aspect, uv.y - (horizonY + 0.30)) - par * 0.6;
  let fd = length(fp);
  let coreGlow = exp(-fd * 24.0) * 1.15 + exp(-fd * 7.5) * 0.28;
  let spikeH = exp(-abs(fp.y) * 260.0) * exp(-abs(fp.x) * 3.8);
  let spikeV = exp(-abs(fp.x) * 280.0) * exp(-abs(fp.y) * 5.2);
  let diagA = exp(-abs(fp.x * 0.707 + fp.y * 0.707) * 320.0) * exp(-fd * 11.0);
  let diagB = exp(-abs(fp.x * 0.707 - fp.y * 0.707) * 320.0) * exp(-fd * 11.0);

  let flareSum = (coreGlow + spikeH * 0.95 + spikeV * 0.78 + (diagA + diagB) * 0.38) * flareIntensity;
  col += mix(amberMid, vec3f(1.0, 0.95, 0.84), smoothstep(0.15, 0.95, coreGlow)) * flareSum;

  return col;
}

@fragment
fn fs_main(@builtin(position) fragPos: vec4f) -> @location(0) vec4f {
  let res = max(u.res_time_scroll.xy, vec2f(1.0, 1.0));
  let uv = fragPos.xy / res;
  let aspect = res.x / res.y;
  let time = u.res_time_scroll.z;
  let scroll = max(u.res_time_scroll.w, 0.0);
  let mouse = clamp(u.mouse_intro_flare.xy, vec2f(0.0), vec2f(1.0));
  let intro = sat(u.mouse_intro_flare.z);
  let flare = max(u.mouse_intro_flare.w, 0.0);
  let dpr = max(u.meta.x, 1.0);

  // Consistent physical-size halftone dots across retina & desktop displays.
  let cellSize = clamp(floor(2.6 * dpr + 0.5), 2.0, 5.0);

  // Smooth exponential-feel opening of the 50/50 split horizon.
  let invIntro = 1.0 - intro;
  let easedIntro = 1.0 - (invIntro * invIntro * invIntro);

  // As user scrolls past the hero, the horizon glides cleanly upward off-screen.
  let horizonY = 0.50 - scroll * 0.86;

  // Intro aperture opens vertically from the center seam (0.50 -> full solar plane).
  let solarTop = mix(0.50, -0.05, easedIntro);
  let solarBottom = mix(0.50, horizonY, easedIntro);
  let topMask = smoothstep(solarTop - 0.004, solarTop + 0.004, uv.y);
  let bottomMask = 1.0 - smoothstep(solarBottom - 0.0018, solarBottom + 0.0018, uv.y);
  let inSolar = topMask * bottomMask * smoothstep(0.01, 0.14, easedIntro);

  let obsCol = obsidianPlane(uv, aspect, fragPos.xy, cellSize, mouse, time, horizonY, scroll, flare);
  var col = obsCol;

  if (inSolar > 0.001) {
    let solCol = solarPlane(uv, aspect, fragPos.xy, cellSize, mouse, time, horizonY, flare);
    col = mix(obsCol, solCol, inSolar);
  }

  // Razor-sharp incandescent amber-peach horizon seam glow (1-2px crisp line + tight halo).
  let seamY = mix(0.50, horizonY, easedIntro);
  let seamDist = abs(uv.y - seamY) * res.y;
  let seamVis = smoothstep(-0.08, 0.02, seamY) * (1.0 - smoothstep(0.95, 1.15, seamY));
  let seamCore = exp(-seamDist * 1.15) * (0.9 + flare * 0.65);
  let seamHalo = exp(-seamDist * 0.14) * (0.28 + flare * 0.25);
  let seamIntroGlow = mix(0.35 + 0.65 * smoothstep(0.0, 0.25, easedIntro), 1.0, easedIntro);
  let seamColor = mix(vec3f(0.949, 0.600, 0.271), vec3f(1.0, 0.91, 0.72), smoothstep(0.2, 0.9, seamCore));
  col += seamColor * (seamCore * 0.72 + seamHalo * 0.36) * seamVis * seamIntroGlow;

  // Very subtle ~3.5% procedural 35mm risograph film grain (static frame if reducedMotion).
  let grainTime = select(floor(time * 24.0), 0.0, u.meta.y > 0.5);
  let grain = hash21(fragPos.xy + vec2f(grainTime * 19.7, grainTime * 7.3)) - 0.5;
  col += vec3f(grain) * 0.036;

  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

export const HORIZON_GLSL_VERT = /* glsl */ `#version 300 es
precision highp float;
void main() {
  vec2 pos[3] = vec2[3](
    vec2(-1.0, -1.0),
    vec2( 3.0, -1.0),
    vec2(-1.0,  3.0)
  );
  gl_Position = vec4(pos[gl_VertexID], 0.0, 1.0);
}
`;

export const HORIZON_GLSL_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform vec4 u_res_time_scroll;   // xy = res, z = time, w = scroll
uniform vec4 u_mouse_intro_flare; // xy = mouse (0..1, top-left), z = intro, w = flare
uniform vec4 u_meta;              // x = dpr, y = reducedMotion

out vec4 fragColor;

float sat(float x) {
  return clamp(x, 0.0, 1.0);
}

float hash21(vec2 p_in) {
  vec2 p = fract(p_in * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec2 a = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(a) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}

float fbm3(vec2 p_in) {
  vec2 p = p_in;
  float sum = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.07 + vec2(17.1, 31.7);
    amp *= 0.49;
  }
  return sum;
}

float bayer4(vec2 cell) {
  uint x = uint(max(cell.x, 0.0)) & 3u;
  uint y = uint(max(cell.y, 0.0)) & 3u;
  uint q0 = x ^ y;
  uint v = ((q0 & 1u) << 3u) | ((y & 1u) << 2u) | (q0 & 2u) | ((y & 2u) >> 1u);
  return (float(v) + 0.5) / 16.0;
}

float halftoneDot(vec2 px, float cellSize, float coverage) {
  vec2 cell = floor(px / cellSize);
  vec2 f = fract(px / cellSize) - 0.5;
  float b = bayer4(cell);
  float dist = length(f) * 1.4142135;
  float thresh = mix(b, dist, 0.32);
  return smoothstep(thresh - 0.14, thresh + 0.14, coverage);
}

vec2 intersectSphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0, -1.0);
  float sq = sqrt(h);
  return vec2(-b - sq, -b + sq);
}

vec3 solarPlane(
  vec2 uv,
  float aspect,
  vec2 px,
  float cellSize,
  vec2 mouse,
  float time,
  float horizonY,
  float flare
) {
  vec3 paperHi = vec3(0.973, 0.769, 0.482);
  vec3 paperMid = vec3(0.949, 0.600, 0.271);
  vec3 paperDeep = vec3(0.898, 0.455, 0.157);
  vec3 plumInk = vec3(0.035, 0.020, 0.031);
  vec3 plumMid = vec3(0.353, 0.090, 0.243);
  vec3 orchidInk = vec3(0.592, 0.188, 0.341);

  float shiftY = uv.y - (horizonY - 0.50);
  vec2 p = vec2((uv.x - 0.5) * aspect, shiftY - 0.25);

  float paperNoise = fbm3(vec2(uv.x * aspect * 7.5, shiftY * 7.5) + vec2(time * 0.008, 0.0));
  float coarseGrain = vnoise(vec2(uv.x * aspect * 32.0, shiftY * 32.0));
  float vignette = length(vec2((uv.x - 0.58) * 1.15, (shiftY - 0.14) * 1.55));
  float grad = sat(0.28 + vignette * 0.42 + (paperNoise - 0.5) * 0.34 + (shiftY / 0.50) * 0.16);
  float lwX = max(uv.x - 0.04, 0.0) * 3.1;
  float lwY = (shiftY - 0.22) * 3.0;
  float leftWarm = exp(-(lwX * lwX) - (lwY * lwY));
  grad = sat(grad + leftWarm * 0.22);

  vec3 col = mix(paperHi, paperMid, smoothstep(0.05, 0.65, grad));
  col = mix(col, paperDeep, smoothstep(0.55, 1.05, grad));

  float b = bayer4(floor(px / cellSize));
  float paperDither = smoothstep(0.0, 1.0, (grad * 0.72 + (coarseGrain - 0.5) * 0.34) + (b - 0.5) * 0.36);
  col = mix(col * 0.94 + paperHi * 0.06, mix(paperMid, paperDeep, 0.58), paperDither * 0.32);

  float bleedDist = length(vec2((uv.x - 0.11) * aspect, (shiftY - 0.10)));
  float bleedMask = (1.0 - smoothstep(0.06, 0.44, bleedDist)) * (0.28 + 0.16 * paperNoise);
  float bleedDot = halftoneDot(px, cellSize, bleedMask * 0.78);
  col = mix(col, orchidInk, bleedDot * 0.38);

  float isWide = smoothstep(0.75, 1.35, aspect);
  float planetScreenX = mix(0.28, 0.21, isWide);
  float planetScreenY = mix(0.24, 0.24, isWide);
  float planetRadius = mix(0.125, 0.175, isWide);

  vec2 par = (mouse - 0.5) * vec2(0.045, 0.028);
  vec2 pCenter = vec2((planetScreenX - 0.5) * aspect, planetScreenY - 0.25);
  vec2 localP = (p - pCenter) + par;

  float roll = -0.26 + (mouse.x - 0.5) * 0.05;
  float cr = cos(roll);
  float sr = sin(roll);
  float pitch = -0.34 + (mouse.y - 0.5) * 0.07;
  float cp = cos(pitch);
  float sp = sin(pitch);

  vec3 ro0 = vec3(localP.x, -localP.y, 4.2);
  vec3 rd0 = normalize(vec3(localP.x * 0.11, -localP.y * 0.11, -1.0));

  vec3 roR = vec3(ro0.x * cr - ro0.y * sr, ro0.x * sr + ro0.y * cr, ro0.z);
  vec3 rdR = vec3(rd0.x * cr - rd0.y * sr, rd0.x * sr + rd0.y * cr, rd0.z);

  vec3 ro = vec3(roR.x, roR.y * cp - roR.z * sp, roR.y * sp + roR.z * cp);
  vec3 rd = vec3(rdR.x, rdR.y * cp - rdR.z * sp, rdR.y * sp + rdR.z * cp);

  vec3 lightDir0 = normalize(vec3(-0.78 + (mouse.x - 0.5) * 0.22, -0.36 - (mouse.y - 0.5) * 0.15, 0.52));
  vec3 lightR = vec3(lightDir0.x * cr - lightDir0.y * sr, lightDir0.x * sr + lightDir0.y * cr, lightDir0.z);
  vec3 lightDir = normalize(vec3(lightR.x, lightR.y * cp - lightR.z * sp, lightR.y * sp + lightR.z * cp));

  vec2 sphereHit = intersectSphere(ro, rd, planetRadius);
  bool hasSphere = sphereHit.x > 0.0;

  float tRing = -1.0;
  if (abs(rd.y) > 0.0001) {
    float tr = -ro.y / rd.y;
    if (tr > 0.0) tRing = tr;
  }
  float ringIn = planetRadius * 1.28;
  float ringOut = planetRadius * 2.48;
  bool hasRing = false;
  float ringBand = 0.0;
  float ringNorm = 0.0;
  float ringShadow = 1.0;
  vec3 ringHitPos = vec3(0.0);

  if (tRing > 0.0) {
    ringHitPos = ro + rd * tRing;
    float ringR = length(ringHitPos.xz);
    if (ringR > ringIn && ringR < ringOut) {
      hasRing = true;
      ringNorm = (ringR - ringIn) / (ringOut - ringIn);
      float cassini = smoothstep(0.032, 0.068, abs(ringNorm - 0.60));
      float encke = 0.35 + 0.65 * smoothstep(0.010, 0.028, abs(ringNorm - 0.85));
      float ringlets = 0.84 + 0.16 * sin(ringNorm * 42.0 + time * 0.06);
      float edgeFade = smoothstep(0.0, 0.045, ringNorm) * (1.0 - smoothstep(0.94, 1.0, ringNorm));
      ringBand = sat(ringlets * cassini * encke * edgeFade);
      vec2 ps = intersectSphere(ringHitPos + lightDir * 0.002, lightDir, planetRadius);
      if (ps.x > 0.0) ringShadow = 0.12;
    }
  }

  float planetHalo = exp(-max(length(localP) - planetRadius * 0.9, 0.0) * 11.0);
  col = mix(col, paperHi, planetHalo * 0.22);

  bool ringInFront = hasRing && (!hasSphere || tRing < sphereHit.x);
  bool ringBehind = hasRing && hasSphere && tRing > sphereHit.x;

  if (ringBehind && ringBand > 0.02) {
    float ang = atan(ringHitPos.z, ringHitPos.x);
    float swirl = 0.5 + 0.5 * sin(ang * 2.0 + time * 0.08);
    float shadowSide = smoothstep(-ringOut * 0.55, ringOut * 0.45, ringHitPos.x);
    float density = ringBand * (0.76 + 0.24 * shadowSide + (1.0 - ringShadow) * 0.22);
    float rDot = halftoneDot(px, cellSize, density * 1.05);
    float rSolid = smoothstep(0.58, 0.88, density);
    vec3 rInk = mix(orchidInk, plumMid, smoothstep(0.15, 0.72, shadowSide + swirl * 0.18));
    rInk = mix(rInk, plumInk, smoothstep(0.45, 0.92, shadowSide + (1.0 - ringShadow) * 0.5));
    col = mix(col, rInk, max(rDot * 0.92, rSolid * 0.88) * sat(ringBand * 1.3));
  }

  if (hasSphere) {
    vec3 hitPos = ro + rd * sphereHit.x;
    vec3 n = normalize(hitPos);
    float ndl = dot(n, lightDir);
    float viewDot = sat(dot(n, -rd));

    float lat = n.y * 12.0 + vnoise(vec2(atan(n.z, n.x) * 2.5, n.y * 5.0)) * 0.75;
    float band = 0.5 + 0.5 * sin(lat + time * 0.05);

    float pRingShadow = 1.0;
    if (abs(lightDir.y) > 0.001) {
      float trs = -hitPos.y / lightDir.y;
      if (trs > 0.0) {
        vec3 sPos = hitPos + lightDir * trs;
        float srLen = length(sPos.xz);
        if (srLen > ringIn && srLen < ringOut) {
          float srn = (srLen - ringIn) / (ringOut - ringIn);
          float scassini = smoothstep(0.03, 0.065, abs(srn - 0.60));
          pRingShadow = mix(1.0, 0.34, scassini * smoothstep(0.0, 0.06, srn) * (1.0 - smoothstep(0.92, 1.0, srn)));
        }
      }
    }

    float direct = sat(ndl * 1.16 + 0.06) * pRingShadow;
    float lit = direct * (0.84 + 0.16 * band);
    float rimBase = 1.0 - viewDot;
    float rim = (rimBase * rimBase * rimBase) * (0.45 + 0.55 * flare) * sat(-ndl + 0.45);

    float darkAmount = sat(1.0 - lit * 1.10);
    float dotScreen = halftoneDot(px, cellSize, smoothstep(0.06, 0.94, darkAmount) * 1.14);
    float fineShadow = smoothstep(0.56, 0.85, darkAmount);

    vec3 pCol = mix(paperHi, paperMid, smoothstep(0.52, 0.95, 1.0 - lit) * 0.72);
    vec3 inkTone = mix(orchidInk, plumMid, smoothstep(0.22, 0.64, darkAmount));
    vec3 deepTone = mix(plumMid, plumInk, smoothstep(0.48, 0.86, darkAmount));
    pCol = mix(pCol, inkTone, dotScreen * 0.90);
    pCol = mix(pCol, deepTone, fineShadow * 0.97);
    pCol = mix(pCol, paperHi, rim * 0.62);

    float edge = smoothstep(0.0, 0.09, viewDot);
    col = mix(col, pCol, edge);
  }

  if (ringInFront && ringBand > 0.02) {
    float acrossX = smoothstep(-ringOut * 0.82, ringOut * 0.48, ringHitPos.x);
    float inShadow = 1.0 - ringShadow;
    float inkCoverage = sat(ringBand * (0.72 + 0.28 * acrossX + 0.22 * inShadow));
    float frontDot = halftoneDot(px, cellSize, inkCoverage * 1.12);
    float frontSolid = smoothstep(0.52, 0.88, ringBand * (0.68 + 0.32 * acrossX + 0.25 * inShadow));

    vec3 rCol = mix(orchidInk, plumMid, smoothstep(0.10, 0.66, acrossX + inShadow * 0.45));
    rCol = mix(rCol, plumInk, smoothstep(0.42, 0.90, acrossX + (1.0 - ringNorm) * 0.14 + inShadow * 0.55));
    float sunlitRim = (1.0 - acrossX) * exp(-abs(ringNorm - 0.16) * 20.0) * ringShadow;
    rCol = mix(rCol, paperHi, sunlitRim * 0.68);
    float ringMask = sat(max(frontDot * 0.94, frontSolid * 0.90) * smoothstep(0.04, 0.28, ringBand));
    col = mix(col, rCol, ringMask);
  }

  return col;
}

vec3 obsidianPlane(
  vec2 uv,
  float aspect,
  vec2 px,
  float cellSize,
  vec2 mouse,
  float time,
  float horizonY,
  float scroll,
  float flare
) {
  vec3 voidCol = vec3(0.024, 0.012, 0.027);
  vec3 plumDeep = vec3(0.353, 0.090, 0.243);
  vec3 magenta = vec3(0.592, 0.188, 0.341);
  vec3 orchid = vec3(0.788, 0.318, 0.525);
  vec3 rose = vec3(0.898, 0.549, 0.702);
  vec3 amberCore = vec3(0.973, 0.769, 0.482);
  vec3 amberMid = vec3(0.949, 0.600, 0.271);

  float localY = uv.y - horizonY;
  float driftY = localY + scroll * 0.22;
  vec2 par = (mouse - 0.5) * vec2(0.024, 0.016);
  vec2 q = vec2((uv.x - 0.5) * aspect, driftY - 0.24) - par;

  float tSlow = time * 0.042;
  vec2 warp1 = vec2(
    fbm3(q * 2.55 + vec2(tSlow, -tSlow * 0.7)),
    fbm3(q * 2.55 + vec2(4.2 - tSlow * 0.5, 1.9 + tSlow * 0.4))
  );
  vec2 warp2 = vec2(
    fbm3(q * 3.1 + warp1 * 1.45 + vec2(1.7, 8.3)),
    fbm3(q * 3.1 + warp1 * 1.45 + vec2(6.1, -2.4))
  );
  float nBase = fbm3(q * 2.85 + warp2 * 1.35);

  float isWideObs = smoothstep(0.65, 1.15, aspect);
  float flareAnchorX = mix(0.79, 0.71, isWideObs);
  vec2 flarePos = vec2((flareAnchorX - 0.5) * aspect, 0.30);
  vec2 dFlare = q - flarePos;
  float ang = 1.24;
  vec2 rotFlare = vec2(
    dFlare.x * cos(ang) + dFlare.y * sin(ang),
    -dFlare.x * sin(ang) + dFlare.y * cos(ang)
  );
  float rLen = max(abs(rotFlare.x) - 0.02, 0.0) * 2.35;
  float ridge = exp(-abs(rotFlare.y + (warp1.x - 0.5) * 0.14) * 16.0) *
                exp(-(rLen * rLen));

  float rsDist = max(length((q - vec2(0.18 * aspect, 0.08)) * vec2(1.05, 1.35)), 0.0001);
  float rightSwirl = exp(-pow(rsDist, 1.6) * 2.6);
  float frX = abs(uv.x - 0.90) * 5.2;
  float farRightEcho = exp(-(frX * frX)) * smoothstep(0.02, 0.48, localY);
  float scrollCalm = mix(1.0, 0.42, smoothstep(0.4, 1.6, scroll));

  float safeZone = mix(
    mix(0.30, 1.0, smoothstep(0.15, 0.78, uv.x) + (1.0 - smoothstep(0.62, 0.88, uv.y))),
    1.0,
    isWideObs
  );

  float filament = pow(max(sat(nBase * 1.22 - 0.18), 0.0001), 1.9);
  float nebDensity = (filament * (0.28 + rightSwirl * 0.92 + farRightEcho * 0.55) + ridge * 0.90) * scrollCalm;
  float deepField = fbm3(q * 1.9 + warp1 * 0.9 + vec2(11.3, 4.7));
  nebDensity = max(nebDensity, pow(max(sat(deepField - 0.32), 0.0001), 2.1) * 0.52 * mix(1.0, 0.55, smoothstep(0.6, 2.0, scroll)));
  nebDensity *= sat(safeZone);

  float obsCell = clamp(floor(mix(1.8, 2.4, isWideObs) * (cellSize / 2.6) + 0.5), 1.5, 4.0);
  float b = bayer4(floor(px / obsCell));
  float ditherVal = nebDensity + (b - 0.5) * mix(0.28, 0.34, isWideObs);
  vec3 col = voidCol;
  col = mix(col, plumDeep, smoothstep(0.12, 0.30, ditherVal) * 0.92);
  col = mix(col, magenta, smoothstep(0.32, 0.54, ditherVal) * 0.95);
  col = mix(col, orchid, smoothstep(0.54, 0.78, ditherVal) * 0.95);
  col = mix(col, rose, smoothstep(0.78, 1.02, ditherVal) * 0.88);

  float spineWarm = ridge * smoothstep(0.35, 0.92, ditherVal) * sat(safeZone);
  col = mix(col, amberMid, spineWarm * mix(0.45, 0.65, isWideObs));

  for (int layer = 0; layer < 2; layer++) {
    float scale = (layer == 1) ? 84.0 : 46.0;
    vec2 sp = vec2(uv.x * aspect, uv.y + scroll * (0.14 + float(layer) * 0.08)) * scale;
    vec2 sc = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    vec2 rnd = hash22(sc + vec2(float(layer) * 37.0, 13.7));
    if (rnd.x > 0.86) {
      vec2 off = (rnd - 0.5) * 0.62;
      float d = length(sf - off);
      float twinkle = 0.55 + 0.45 * sin(time * (1.2 + rnd.y * 2.4) + rnd.x * 41.0);
      float rad = (layer == 1) ? 0.065 : 0.085;
      float starMask = (1.0 - smoothstep(0.0, rad, d)) * twinkle;
      vec3 starCol = mix(rose, amberCore, fract(rnd.x * 13.7));
      col += starCol * starMask * ((layer == 1) ? 0.52 : 0.75);
    }
  }

  float flareIntensity = (mix(0.78, 1.0, isWideObs) + flare * 1.15) * mix(1.0, 0.25, smoothstep(0.25, 1.35, scroll));
  vec2 fp = vec2((uv.x - flareAnchorX) * aspect, uv.y - (horizonY + 0.30)) - par * 0.6;
  float fd = length(fp);
  float coreGlow = exp(-fd * 24.0) * 1.15 + exp(-fd * 7.5) * 0.28;
  float spikeH = exp(-abs(fp.y) * 260.0) * exp(-abs(fp.x) * 3.8);
  float spikeV = exp(-abs(fp.x) * 280.0) * exp(-abs(fp.y) * 5.2);
  float diagA = exp(-abs(fp.x * 0.707 + fp.y * 0.707) * 320.0) * exp(-fd * 11.0);
  float diagB = exp(-abs(fp.x * 0.707 - fp.y * 0.707) * 320.0) * exp(-fd * 11.0);

  float flareSum = (coreGlow + spikeH * 0.95 + spikeV * 0.78 + (diagA + diagB) * 0.38) * flareIntensity;
  col += mix(amberMid, vec3(1.0, 0.95, 0.84), smoothstep(0.15, 0.95, coreGlow)) * flareSum;

  return col;
}

void main() {
  vec2 res = max(u_res_time_scroll.xy, vec2(1.0, 1.0));
  // Flip Y to match WebGPU @builtin(position) top-left origin.
  vec2 fragPx = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 uv = fragPx / res;
  float aspect = res.x / res.y;
  float time = u_res_time_scroll.z;
  float scroll = max(u_res_time_scroll.w, 0.0);
  vec2 mouse = clamp(u_mouse_intro_flare.xy, vec2(0.0), vec2(1.0));
  float intro = sat(u_mouse_intro_flare.z);
  float flare = max(u_mouse_intro_flare.w, 0.0);
  float dpr = max(u_meta.x, 1.0);

  float cellSize = clamp(floor(2.6 * dpr + 0.5), 2.0, 5.0);
  float invIntro = 1.0 - intro;
  float easedIntro = 1.0 - (invIntro * invIntro * invIntro);
  float horizonY = 0.50 - scroll * 0.86;

  float solarTop = mix(0.50, -0.05, easedIntro);
  float solarBottom = mix(0.50, horizonY, easedIntro);
  float topMask = smoothstep(solarTop - 0.004, solarTop + 0.004, uv.y);
  float bottomMask = 1.0 - smoothstep(solarBottom - 0.0018, solarBottom + 0.0018, uv.y);
  float inSolar = topMask * bottomMask * smoothstep(0.01, 0.14, easedIntro);

  vec3 obsCol = obsidianPlane(uv, aspect, fragPx, cellSize, mouse, time, horizonY, scroll, flare);
  vec3 col = obsCol;

  if (inSolar > 0.001) {
    vec3 solCol = solarPlane(uv, aspect, fragPx, cellSize, mouse, time, horizonY, flare);
    col = mix(obsCol, solCol, inSolar);
  }

  float seamY = mix(0.50, horizonY, easedIntro);
  float seamDist = abs(uv.y - seamY) * res.y;
  float seamVis = smoothstep(-0.08, 0.02, seamY) * (1.0 - smoothstep(0.95, 1.15, seamY));
  float seamCore = exp(-seamDist * 1.15) * (0.9 + flare * 0.65);
  float seamHalo = exp(-seamDist * 0.14) * (0.28 + flare * 0.25);
  float seamIntroGlow = mix(0.35 + 0.65 * smoothstep(0.0, 0.25, easedIntro), 1.0, easedIntro);
  vec3 seamColor = mix(vec3(0.949, 0.600, 0.271), vec3(1.0, 0.91, 0.72), smoothstep(0.2, 0.9, seamCore));
  col += seamColor * (seamCore * 0.72 + seamHalo * 0.36) * seamVis * seamIntroGlow;

  float grainTime = (u_meta.y > 0.5) ? 0.0 : floor(time * 24.0);
  float grain = hash21(fragPx + vec2(grainTime * 19.7, grainTime * 7.3)) - 0.5;
  col += vec3(grain) * 0.036;

  fragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`;

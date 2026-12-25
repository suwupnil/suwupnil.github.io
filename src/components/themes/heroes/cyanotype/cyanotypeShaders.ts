// Procedural Cyanotype Cross shaders — WebGPU (WGSL) + WebGL2 (GLSL ES 3.00)
// Matches the darkroom xerox-carbon void, razor-cut asymmetric Greek cross,
// Prussian-to-glacier-cyan silver-halide mezzotint emulsion, 45° cross-hatching,
// ping-pong UV sunlight exposure persistence, click enlarger strobe, and
// refracting circular drafting loupe with 2px chromatic silver-halide rim.

export const CYANOTYPE_UNIFORM_FLOATS = 24; // 6 x vec4f = 96 bytes

/**
 * Shared WGSL vertex shader generating a single fullscreen triangle.
 * Top-left UV origin (0,0) matches DOM pointer coordinates directly.
 */
export const CYANOTYPE_WGSL_EXPOSE = /* wgsl */ `
struct Uniforms {
  u0: vec4f, // res.x, res.y, time, dt
  u1: vec4f, // ptrX, ptrY, prevPtrX, prevPtrY
  u2: vec4f, // lensX, lensY, lensAlpha, ptrSpeed
  u3: vec4f, // strobeStrength, strobeAge, strobeX, strobeY
  u4: vec4f, // scrollNorm, isMobile, reducedMotion, jaduStrength
  u5: vec4f, // revealProgress, ptrActive, stampUvFlag, ambientSeed
};

@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(1) var prevTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VSOut {
  var out: VSOut;
  let x = f32((idx << 1u) & 2u);
  let y = f32(idx & 2u);
  // Clip space [-1, 3], UV top-left (0,0) to bottom-right (1,1)
  out.pos = vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  out.uv = vec2f(x, y);
  return out;
}

fn segDist(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let denom = max(dot(ba, ba), 1e-6);
  let h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
  return length(pa - ba * h);
}

fn hash21(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn vnoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn sq(x: f32) -> f32 {
  return x * x;
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4f {
  let res = max(U.u0.xy, vec2f(1.0, 1.0));
  let aspect = res.x / res.y;
  let dt = clamp(U.u0.w, 0.001, 0.05);
  let time = U.u0.z;
  let reduced = U.u4.z > 0.5;
  let isMobile = U.u4.y > 0.5;
  let ptrActive = U.u5.y;

  let prev = textureSampleLevel(prevTex, samp, in.uv, 0.0);

  // Smooth exponential re-oxidation fade with tiny linear floor so 8-bit buffer drains to exact 0
  let decayRate = select(0.58, 1.8, reduced);
  var exposure = max(0.0, prev.r * exp(-dt * decayRate) - dt * 0.018);
  var frostPeak = max(0.0, prev.g * exp(-dt * 1.15) - dt * 0.025);
  var ringStamp = max(0.0, prev.b * exp(-dt * 1.9) - dt * 0.035);

  let aspectScale = vec2f(aspect, 1.0);
  let p = in.uv * aspectScale;

  // Velocity-interpolated UV sunlight brush capsule
  if (ptrActive > 0.01 && U.u5.z > 0.5) {
    let a = U.u1.zw * aspectScale;
    let b = U.u1.xy * aspectScale;
    let d = segDist(p, a, b);

    // Organic feathered emulsion edge wobble
    let edgeNoise = vnoise(in.uv * vec2f(42.0, 26.0) + vec2f(time * 0.15, -time * 0.11));
    let brushRad = select(0.044, 0.068, isMobile) * (0.88 + 0.24 * edgeNoise);
    let speedBoost = clamp(U.u2.w * 0.22, 0.0, 0.35);

    let core = smoothstep(brushRad * 0.92, 0.0, d);
    let halo = smoothstep(brushRad * 2.15, 0.0, d) * 0.42;
    let energy = (core * (0.72 + speedBoost) + halo) * ptrActive;

    exposure = max(exposure, clamp(energy * 1.12, 0.0, 1.0));
    frostPeak = max(frostPeak, clamp(core * 0.96 * ptrActive, 0.0, 1.0));
  }

  // Click UV enlarger strobe bloom stamped gently into exposure memory
  let strobeStr = U.u3.x;
  let strobeAge = U.u3.y;
  if (strobeStr > 0.01) {
    let sc = U.u3.zw * aspectScale;
    let ds = length(p - sc);
    let ringR = strobeAge * 0.95;
    let ring = exp(-sq((ds - ringR) * 14.0)) * strobeStr * 0.72;
    let centerFlash = smoothstep(0.24, 0.0, ds) * strobeStr * 0.48;
    exposure = max(exposure, clamp(ring + centerFlash, 0.0, 1.0));
    ringStamp = max(ringStamp, clamp(ring * 1.1, 0.0, 1.0));
  }

  return vec4f(clamp(exposure, 0.0, 1.0), clamp(frostPeak, 0.0, 1.0), clamp(ringStamp, 0.0, 1.0), 1.0);
}
`;

export const CYANOTYPE_WGSL_MAIN = /* wgsl */ `
struct Uniforms {
  u0: vec4f, // res.x, res.y, time, dt
  u1: vec4f, // ptrX, ptrY, prevPtrX, prevPtrY
  u2: vec4f, // lensX, lensY, lensAlpha, ptrSpeed
  u3: vec4f, // strobeStrength, strobeAge, strobeX, strobeY
  u4: vec4f, // scrollNorm, isMobile, reducedMotion, jaduStrength
  u5: vec4f, // revealProgress, ptrActive, stampUvFlag, ambientSeed
};

@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(1) var exposeTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VSOut {
  var out: VSOut;
  let x = f32((idx << 1u) & 2u);
  let y = f32(idx & 2u);
  out.pos = vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  out.uv = vec2f(x, y);
  return out;
}

fn hash21(p: vec2f) -> f32 {
  var q = fract(p * vec2f(127.1, 311.7));
  q += dot(q, q + 34.53);
  return fract(q.x * q.y);
}

fn hash22(p: vec2f) -> vec2f {
  let q = vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)));
  return fract(sin(q) * 43758.5453123);
}

fn ign(pixel: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(pixel, vec2f(0.06711056, 0.00583715))));
}

fn vnoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm5(pIn: vec2f) -> f32 {
  var p = pIn;
  var sum = 0.0;
  var amp = 0.52;
  let rot = mat2x2f(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 5; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.04 + vec2f(13.7, -7.3);
    amp *= 0.50;
  }
  return sum;
}

fn fbm3(pIn: vec2f) -> f32 {
  var p = pIn;
  var sum = 0.0;
  var amp = 0.55;
  let rot = mat2x2f(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 3; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.08 + vec2f(-4.1, 11.2);
    amp *= 0.48;
  }
  return sum;
}

// Sparse curved micro paper fibers (like a scanned 90s darkroom xerox)
fn paperFibers(pixel: vec2f, res: vec2f) -> f32 {
  let cellSize = 112.0;
  let cell = floor(pixel / cellSize);
  let local = (pixel - cell * cellSize) / cellSize;
  let r = hash22(cell + vec2f(17.3, 9.1));
  if (r.x < 0.72) {
    return 0.0;
  }
  let r2 = hash22(cell + vec2f(41.7, 23.4));
  let p0 = 0.14 + r2 * 0.72;
  let ang = r.y * 6.2831853;
  let len = 0.14 + fract(r.x * 13.7) * 0.24;
  let dir = vec2f(cos(ang), sin(ang));
  let q = local - p0;
  let t = clamp(dot(q, dir) / len, 0.0, 1.0);
  // Subtle organic curve bend along fiber
  let nrm = vec2f(-dir.y, dir.x);
  let bend = sin(t * 3.14159) * (r.y - 0.5) * 0.09;
  let d = length(q - dir * (t * len) - nrm * bend) * cellSize;
  let w = 0.65;
  let alpha = smoothstep(w, 0.1, d) * smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.84, t);
  let density = mix(0.28, 0.52, fract(r2.x * 7.3));
  return alpha * density;
}

// Secondary fine scratch fibers
fn fineDust(pixel: vec2f) -> f32 {
  // Fine white photocopy specks
  let h1 = hash21(floor(pixel * 0.88) + vec2f(3.7, 19.2));
  let speck = smoothstep(0.9945, 0.9994, h1) * 0.58;
  // Rare 2px bright paper fleck
  let h2 = hash21(floor(pixel * 0.45) + vec2f(71.1, 12.8));
  let fleck = smoothstep(0.9990, 0.99985, h2) * 0.78;
  return clamp(speck + fleck, 0.0, 0.85);
}

fn sq(x: f32) -> f32 {
  return x * x;
}

// 7-stop Prussian-to-glacier-cyan silver-halide ramp
fn cyanotypeRamp(tIn: f32) -> vec3f {
  let t = clamp(tIn, 0.0, 1.0);
  let c0 = vec3f(0.047, 0.075, 0.094); // #0c1318 unexposed silver-halide black
  let c1 = vec3f(0.118, 0.263, 0.376); // #1e4360 deep Prussian ferric wash
  let c2 = vec3f(0.251, 0.384, 0.482); // #40627b mid cyanotype steel-blue
  let c3 = vec3f(0.369, 0.569, 0.678); // #5e91ad developed cerulean stipple
  let c4 = vec3f(0.588, 0.800, 0.910); // #96cce8 glacier-silver cyan highlight
  let c5 = vec3f(0.784, 0.863, 0.902); // #c8dce6 overexposed frost shoulder
  let c6 = vec3f(0.941, 0.933, 0.945); // #f0eef1 bleached UV paper crest

  if (t < 0.22) { return mix(c0, c1, t / 0.22); }
  if (t < 0.48) { return mix(c1, c2, (t - 0.22) / 0.26); }
  if (t < 0.68) { return mix(c2, c3, (t - 0.48) / 0.20); }
  if (t < 0.85) { return mix(c3, c4, (t - 0.68) / 0.17); }
  if (t < 0.95) { return mix(c4, c5, (t - 0.85) / 0.10); }
  return mix(c5, c6, (t - 0.95) / 0.05);
}

struct SceneSample {
  color: vec3f,
  emulsion: f32,
  crossMask: f32,
};

fn evaluateScene(uv: vec2f, pixel: vec2f, res: vec2f, magBias: f32) -> SceneSample {
  let time = U.u0.z;
  let scroll = U.u4.x;
  let isMobile = U.u4.y > 0.5;
  let reduced = U.u4.z > 0.5;
  let jadu = U.u4.w;
  let strobeStr = U.u3.x;
  let strobeAge = U.u3.y;
  let aspect = res.x / max(res.y, 1.0);

  let driftT = select(time * 0.036, 0.0, reduced);

  // Subtle parallax drift on scroll
  let parV = vec2f(0.0, scroll * -0.055);
  let parH = vec2f(0.0, scroll * 0.035);

  // ── 1. Matte Photocopy-Carbon Charcoal Void (#111315 -> #1e2022 -> #282a2c)
  let voidP = uv * vec2f(aspect, 1.0);
  let tonerMacro = fbm3(voidP * 2.6 + vec2f(1.4, -0.9));
  let tonerGrain = vnoise(pixel * 0.22 + vec2f(17.1, 4.3));
  let drumFine = vnoise(vec2f(uv.x * 22.0, pixel.y * 0.55));
  let voidLuma = 0.068
    + tonerMacro * 0.036
    + (tonerGrain - 0.5) * 0.022
    + (drumFine - 0.5) * 0.010;
  // Slightly warmer xerox charcoal rather than pure OLED black
  var voidCol = vec3f(voidLuma * 0.96, voidLuma * 1.00, voidLuma * 1.04);

  // Fine high-frequency carbon speckle across void
  let grainHi = ign(pixel + vec2f(13.0, 29.0));
  voidCol += vec3f((grainHi - 0.5) * 0.048);

  // Two whisper-faint horizontal fold creases (matches reference.png!)
  let fold1Y = 0.188 + (vnoise(vec2f(uv.x * 6.0, 1.2)) - 0.5) * 0.0022;
  let fold2Y = 0.785 + (vnoise(vec2f(uv.x * 6.0, 9.4)) - 0.5) * 0.0022;
  let f1 = exp(-sq((uv.y - fold1Y) * res.y * 0.65));
  let f1s = exp(-sq((uv.y - (fold1Y + 1.8 / res.y)) * res.y * 0.55));
  let f2 = exp(-sq((uv.y - fold2Y) * res.y * 0.62));
  let f2s = exp(-sq((uv.y - (fold2Y + 1.8 / res.y)) * res.y * 0.52));
  voidCol += vec3f(0.055) * (f1 * 0.68 + f2 * 0.52) - vec3f(0.030) * (f1s + f2s);

  // Subtle corner vignette for quiet darkroom breathing room
  let edgeDist = length((uv - vec2f(0.5, 0.48)) * vec2f(1.22, 1.38));
  voidCol *= mix(1.04, 0.72, smoothstep(0.45, 1.15, edgeDist));

  // Add subtle paper fibers & white dust specks to the carbon void
  let fibers = paperFibers(pixel, res);
  let dust = fineDust(pixel);
  voidCol = mix(voidCol, vec3f(0.84, 0.87, 0.90), clamp(fibers * 0.42 + dust * 0.68, 0.0, 0.72));

  // ── 2. Asymmetric Razor-Cut Greek Cross SDF (subtle torn-paper FBM edge!)
  let vCenter = select(0.492, 0.495, isMobile);
  let vHalfWExact = select(0.129, 0.242, isMobile); // 25.8% desktop, 48.4% mobile!

  let tornV = (vnoise(vec2f(uv.y * 85.0, 2.7)) - 0.5) * 0.0014
    + (vnoise(vec2f(uv.y * 260.0, 9.1)) - 0.5) * 0.0007;
  let distV = abs(uv.x - vCenter + tornV) - vHalfWExact;
  let pxW = 1.1 / res.x;
  let maskV = smoothstep(pxW, -pxW, distV);

  // Horizontal strip: subtle +2.2° zine collage tilt rising gently left -> right (matches reference.png!)
  let tiltAngle = select(0.039, 0.020, isMobile); // rises upward left->right in top-down UV!
  let ct = cos(tiltAngle);
  let st = sin(tiltAngle);
  let hPivot = vec2f(0.50, select(0.468, 0.455, isMobile));
  let hRel = (uv - hPivot) * vec2f(aspect, 1.0);
  let hRot = vec2f(hRel.x * ct - hRel.y * st, hRel.x * st + hRel.y * ct);
  let hHalfH = select(0.175, 0.145, isMobile); // 35.0% desktop, 29.0% mobile!
  let tornH = (vnoise(vec2f(hRot.x * 54.0, 14.3)) - 0.5) * 0.0016
    + (vnoise(vec2f(hRot.x * 190.0, 4.9)) - 0.5) * 0.0008;
  let distH = abs(hRot.y + tornH) - hHalfH;
  let pxH = 1.15 / res.y;
  let maskH = smoothstep(pxH, -pxH, distH);

  let crossMask = max(maskV, maskH);

  // Subtle drop shadow cast by upper horizontal collage strip onto vertical strip & void
  let dropShadowH = smoothstep(0.016, 0.0, max(distH, 0.0)) * (1.0 - maskH) * 0.36;
  let dropShadowV = smoothstep(0.010, 0.0, max(distV, 0.0)) * (1.0 - maskV) * 0.24;

  // ── 3. Abstract Prussian Silver-Halide Emulsion (NO ferns, NO leaves, NO faces!)
  // Moody high-contrast darkroom ink pools + coarse mezzotint stipple (matches reference.png!)
  let pV = (uv + parV) * vec2f(aspect * 1.45, 1.45);
  let wV = vec2f(
    fbm5(pV * 1.35 + vec2f(driftT * 0.8, 3.1)),
    fbm5(pV * 1.35 + vec2f(7.4, -driftT * 0.65))
  );
  let flowV = fbm5(pV * 1.85 + (wV - vec2f(0.5)) * 2.15 + vec2f(2.2, 5.7));
  let ridgeV = 1.0 - abs(flowV * 2.0 - 1.0);
  // Crisp narrow glacier-cyan rim on far-left of vertical strip; deep iron-gall pools dominate center/right
  let edgeLightV = smoothstep(0.46, 0.08, abs(uv.x - (vCenter - vHalfWExact * 0.78)) / max(vHalfWExact, 0.01));
  let topPocket = exp(-length((uv - vec2f(vCenter + 0.025, 0.14)) * vec2f(7.2, 4.4)) * 1.25);
  let botPocket = exp(-length((uv - vec2f(vCenter + 0.032, 0.81)) * vec2f(6.8, 4.2)) * 1.18);
  var emV = mix(flowV, ridgeV, 0.28) * 0.76 + edgeLightV * 0.22 - topPocket * 0.38 - botPocket * 0.34;
  let leftRimV = smoothstep(vHalfWExact * 0.26, 0.0, abs(uv.x - (vCenter - vHalfWExact * 0.84)));
  emV += leftRimV * 0.24 * (0.42 + 0.58 * flowV);

  // Horizontal strip emulsion — deep iron-gall waves surging under a misty glacier-cyan upper rim
  let pH = (vec2f(hRot.x, hRot.y) + parH) * vec2f(1.25, 1.9);
  let wH = vec2f(
    fbm5(pH * 1.18 + vec2f(-driftT * 0.7, 9.2)),
    fbm5(pH * 1.18 + vec2f(4.6, driftT * 0.55))
  );
  let flowH = fbm5(pH * 1.58 + (wH - vec2f(0.5)) * 2.4 + vec2f(11.3, 1.9));
  let upperMistH = smoothstep(0.08, -0.17, hRot.y + (flowH - 0.5) * 0.24);
  let darkBandLow = smoothstep(-0.02, 0.16, hRot.y + (flowH - 0.5) * 0.18);
  let wingL = exp(-sq((uv.x - 0.06) * 4.4) - sq((hRot.y + 0.07) * 5.2));
  let wingR = exp(-sq((uv.x - 0.90) * 4.2) - sq((hRot.y + 0.04) * 5.0));
  let darkSwirlL = exp(-sq((uv.x - 0.18) * 5.2) - sq((hRot.y - 0.06) * 6.5));
  let darkSwirlR = exp(-sq((uv.x - 0.79) * 5.0) - sq((hRot.y - 0.02) * 6.2));
  var emH = flowH * 0.58 + upperMistH * 0.30 + wingL * 0.15 + wingR * 0.16
    - darkBandLow * 0.32 - darkSwirlL * 0.36 - darkSwirlR * 0.34;

  // Taped overlap seam where horizontal strip crosses over vertical strip
  let overlapMask = maskH * maskV;
  let seamEdgeH = smoothstep(0.009, 0.0, abs(distH)) * maskV;
  let seamEdgeV = smoothstep(0.008, 0.0, abs(distV)) * maskH;
  var emulsion = mix(emV, emH + 0.024, maskH);
  emulsion += overlapMask * 0.015;
  emulsion = emulsion - seamEdgeH * 0.055 + seamEdgeV * 0.025;

  // Moody contrast S-curve + pull resting white crest back so UV cursor bloom explodes!
  emulsion = smoothstep(0.10, 0.94, emulsion) * 0.84;
  emulsion = clamp(emulsion, 0.0, 1.0);

  // ── 4. Carved Iron-Gall / Prussian Shadow Pool behind "me: Swapnil / suwupnil"
  // Guarantees crisp >8:1 readability for bleached-paper #f0eef1 wordmark
  let poolMain = length((uv - vec2f(0.50, select(0.495, 0.465, isMobile))) * vec2f(select(2.9, 2.1, isMobile), select(6.2, 5.4, isMobile)));
  let poolSub = length((uv - vec2f(select(0.61, 0.56, isMobile), select(0.61, 0.56, isMobile))) * vec2f(4.2, 7.6));
  let shadowPool = max(
    smoothstep(1.05, 0.12, poolMain),
    smoothstep(0.95, 0.15, poolSub) * 0.85
  );
  emulsion *= mix(1.0, 0.38, shadowPool * 0.88);

  // ── 5. Sample Ping-Pong UV Sunlight Exposure Buffer
  let uvSample = textureSampleLevel(exposeTex, samp, uv, 0.0);
  let uvExp = uvSample.r;
  let uvFrost = uvSample.g;
  let uvRing = uvSample.b;

  // Push exposure UP through the mezzotint emulsion before stippling!
  emulsion = clamp(emulsion + uvExp * 0.78 + uvFrost * 0.32, 0.0, 1.0);

  // Click enlarger strobe expanding ring
  if (strobeStr > 0.01) {
    let sc = U.u3.zw * vec2f(aspect, 1.0);
    let ds = length(voidP - sc);
    let flashRing = exp(-sq((ds - strobeAge * 1.15) * 18.0)) * strobeStr;
    emulsion = clamp(emulsion + strobeStr * 0.24 + flashRing * 0.58, 0.0, 1.0);
    // Faint flash across outer carbon void
    voidCol += vec3f(0.06, 0.10, 0.13) * (strobeStr * 0.35 + flashRing * 0.55);
  }

  // Jadu ("bcfe") harmonic Prussian-to-ice wave
  if (jadu > 0.01) {
    let wave = 0.5 + 0.5 * sin(uv.x * 16.0 - time * 5.2 + sin(uv.y * 8.0) * 1.4);
    emulsion = clamp(emulsion + wave * jadu * 0.28, 0.0, 1.0);
  }

  // ── 6. Dense Coarse Stochastic Mezzotint Stipple Grain + Whisper-Faint 45° Cross-Hatch
  let stippleCoord = pixel * select(1.0, 0.88, magBias > 0.0);
  let dither1 = ign(stippleCoord);
  let dither2 = hash21(floor(stippleCoord * 0.52) + vec2f(21.4, 7.9));
  let dither3 = hash21(floor(stippleCoord * 0.33) + vec2f(5.1, 33.7));
  let ditherMix = dither1 * 0.34 + dither2 * 0.44 + dither3 * 0.22 - 0.5;

  // High-density raw xerox/mezzotint stipple strongest across mid-tones & UV bloom edges
  let midToneWeight = 0.62 + 1.05 * (1.0 - abs(emulsion * 2.0 - 1.0));
  let stippleAmt = (0.42 + uvExp * 0.24) * midToneWeight;

  // Whisper-faint organic 45° / -45° grain-broken hatch (avoid denim-twill look!)
  let hatchNoise = 0.45 + 0.55 * vnoise(pixel * 0.14);
  let diagA = sin((pixel.x + pixel.y) * 1.15);
  let diagB = sin((pixel.x - pixel.y) * 1.15);
  let hatchBand = smoothstep(0.18, 0.36, emulsion) * smoothstep(0.72, 0.50, emulsion);
  let hatch = (diagA * 0.55 + diagB * 0.45) * 0.015 * hatchBand * hatchNoise;

  // Quantized stochastic emulsion pushed through the 7-stop Prussian-to-frost ramp
  let eDithered = clamp(emulsion + ditherMix * stippleAmt + hatch, 0.0, 1.0);
  var emCol = cyanotypeRamp(eDithered);

  // Crisp capillary ferric edge bloom along high-contrast mid-highlight contours
  let capillary = exp(-sq((emulsion - 0.62) * 12.0));
  emCol = mix(emCol, emCol * vec3f(0.84, 0.93, 1.02), capillary * 0.22);

  // Extra crystalline white-frost sparkle at the peak of UV cursor exposure
  let frostGrain = step(0.32 - uvFrost * 0.24, hash21(floor(pixel * 0.75) + vec2f(3.3, 41.7)));
  emCol = mix(emCol, vec3f(0.941, 0.933, 0.945), clamp(uvFrost * 0.72 * frostGrain + uvRing * 0.35, 0.0, 0.88));

  // Add subtle xerox fold crease bleeding faintly across the horizontal collage strip
  emCol += vec3f(0.068, 0.082, 0.092) * (f1 * 0.45 + f2 * 0.42);
  // Subtle micro dust/fibers inside emulsion too
  emCol = mix(emCol, vec3f(0.91, 0.93, 0.95), clamp(dust * 0.48 + fibers * 0.24, 0.0, 0.52));

  // Crisp razor-cut paper rim bevel along strip edges
  let bevelH = smoothstep(0.0028, 0.0, abs(distH)) * maskH;
  let bevelV = smoothstep(0.0024, 0.0, abs(distV)) * maskV * (1.0 - maskH);
  emCol += vec3f(0.08, 0.11, 0.13) * (bevelH * 0.52 + bevelV * 0.45);

  // Darkroom drop shadow cast onto void underneath cross
  let shadowedVoid = voidCol * (1.0 - max(dropShadowH, dropShadowV));
  var col = mix(shadowedVoid, emCol, crossMask);

  // Subtle ambient UV registration crosshairs (+) only during strobe pulse
  if (strobeStr > 0.05) {
    let cornerDist = min(
      min(length(uv - vec2f(0.06, 0.16)), length(uv - vec2f(0.94, 0.16))),
      min(length(uv - vec2f(0.06, 0.84)), length(uv - vec2f(0.94, 0.84)))
    );
    if (cornerDist < 0.024) {
      let localA = min(abs(uv.x - 0.06), abs(uv.x - 0.94)) * res.x;
      let localB = min(abs(uv.y - 0.16), abs(uv.y - 0.84)) * res.y;
      let crossArm = max(
        smoothstep(0.8, 0.0, localA) * smoothstep(11.0, 8.0, localB),
        smoothstep(0.8, 0.0, localB) * smoothstep(11.0, 8.0, localA)
      );
      col = mix(col, vec3f(0.71, 0.86, 0.94), crossArm * strobeStr * 0.72);
    }
  }

  // Soft fade into pure matte carbon void as user scrolls past hero
  let scrollFade = smoothstep(0.45, 1.18, scroll);
  col = mix(col, vec3f(0.067, 0.075, 0.082), scrollFade * 0.86);

  var out: SceneSample;
  out.color = col;
  out.emulsion = emulsion;
  out.crossMask = crossMask;
  return out;
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4f {
  let res = max(U.u0.xy, vec2f(1.0, 1.0));
  let pixel = in.uv * res;
  let scene = evaluateScene(in.uv, pixel, res, 0.0);
  var col = scene.color;

  // ── Optical Drafting Loupe w/ Real Refraction & 2px Chromatic Silver-Halide Rim
  let lensAlpha = U.u2.z;
  let isMobile = U.u4.y > 0.5;
  if (lensAlpha > 0.01 && !isMobile) {
    let lCenter = U.u2.xy * res;
    let delta = pixel - lCenter;
    let dist = length(delta);
    let radius = 27.0;

    if (dist < radius + 8.0) {
      let nDist = dist / radius;

      // Drop shadow beneath glass loupe bevel
      let glassShadow = smoothstep(radius + 7.5, radius - 1.0, dist) * (1.0 - smoothstep(radius, radius - 1.0, dist));
      col *= (1.0 - glassShadow * 0.42 * lensAlpha);

      if (dist <= radius + 2.5) {
        let dir = delta / max(dist, 0.001);
        // Subtle barrel lens refraction magnifying underlying stipple emulsion by 1.22x
        let warp = 1.0 - 0.19 * (1.0 - nDist * nDist * 0.55);
        let refrUv = (lCenter + delta * warp) / res;

        // Chromatic silver-halide edge dispersion strictly on ~2-3px rim bevel
        let rimBand = smoothstep(radius - 4.2, radius - 0.6, dist) * smoothstep(radius + 2.2, radius - 0.2, dist);
        let chromaShift = (1.6 + rimBand * 1.9 + U.u3.x * 1.6) / res;

        let sC = evaluateScene(refrUv, refrUv * res, res, 1.0);
        var glassCol = sC.color;

        if (rimBand > 0.02) {
          let sR = evaluateScene(refrUv + dir * chromaShift, (refrUv + dir * chromaShift) * res, res, 1.0);
          let sB = evaluateScene(refrUv - dir * chromaShift, (refrUv - dir * chromaShift) * res, res, 1.0);
          glassCol = vec3f(sR.color.r * 1.06, glassCol.g, sB.color.b * 1.12);
        }

        // Cool frosted optical lift + subtle specular crescent inside top-left rim
        glassCol = glassCol * 1.14 + vec3f(0.055, 0.088, 0.112);
        let spec = pow(max(0.0, dot(dir, normalize(vec2f(-0.68, -0.73)))), 5.0) * smoothstep(0.55, 0.96, nDist);
        glassCol += vec3f(0.72, 0.86, 0.94) * spec * 0.34;

        // Crisp hairline crosshair inside optical loupe
        let chH = smoothstep(0.85, 0.0, abs(delta.y)) * smoothstep(radius - 3.5, radius - 6.0, dist);
        let chV = smoothstep(0.85, 0.0, abs(delta.x)) * smoothstep(radius - 3.5, radius - 6.0, dist);
        let chTick = max(chH, chV) * 0.58;
        glassCol = mix(glassCol, vec3f(0.94, 0.96, 0.98), chTick);

        // Delicate 2px silver-halide metallic rim ring
        let innerEdge = smoothstep(radius - 1.7, radius - 0.5, dist) * smoothstep(radius + 0.6, radius - 0.4, dist);
        let outerWarm = smoothstep(radius - 0.2, radius + 0.9, dist) * smoothstep(radius + 2.1, radius + 0.8, dist);
        glassCol = mix(glassCol, vec3f(0.76, 0.88, 0.95), innerEdge * 0.92);
        glassCol = mix(glassCol, vec3f(0.92, 0.81, 0.68), outerWarm * 0.64);

        let insideMask = smoothstep(radius + 1.4, radius - 0.6, dist);
        col = mix(col, glassCol, insideMask * lensAlpha);
      }
    }
  }

  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

// ─────────────────────────────────────────────────────────────────────────────
// WebGL2 GLSL ES 3.00 Parity Shaders
// ─────────────────────────────────────────────────────────────────────────────

export const CYANOTYPE_VERT_GLSL = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(pos.x, pos.y); // top-left (0,0) -> bottom-right (1,1)
  gl_Position = vec4(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0, 0.0, 1.0);
}
`;

export const CYANOTYPE_EXPOSE_FRAG_GLSL = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec4 u0; // res.x, res.y, time, dt
uniform vec4 u1; // ptrX, ptrY, prevPtrX, prevPtrY
uniform vec4 u2; // lensX, lensY, lensAlpha, ptrSpeed
uniform vec4 u3; // strobeStrength, strobeAge, strobeX, strobeY
uniform vec4 u4; // scrollNorm, isMobile, reducedMotion, jaduStrength
uniform vec4 u5; // revealProgress, ptrActive, stampUvFlag, ambientSeed
uniform sampler2D uPrevTex;

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float denom = max(dot(ba, ba), 1e-6);
  float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
  return length(pa - ba * h);
}

float hash21(vec2 p) {
  vec2 q = fract(p * vec2(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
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

float sq(float x) {
  return x * x;
}

void main() {
  vec2 res = max(u0.xy, vec2(1.0));
  float aspect = res.x / res.y;
  float dt = clamp(u0.w, 0.001, 0.05);
  float time = u0.z;
  bool reduced = u4.z > 0.5;
  bool isMobile = u4.y > 0.5;
  float ptrActive = u5.y;

  // Flip Y to match OpenGL texture coordinates (FBO written via vUv top-left)
  vec4 prev = textureLod(uPrevTex, vec2(vUv.x, 1.0 - vUv.y), 0.0);

  float decayRate = reduced ? 1.8 : 0.58;
  float exposure = max(0.0, prev.r * exp(-dt * decayRate) - dt * 0.018);
  float frostPeak = max(0.0, prev.g * exp(-dt * 1.15) - dt * 0.025);
  float ringStamp = max(0.0, prev.b * exp(-dt * 1.9) - dt * 0.035);

  vec2 aspectScale = vec2(aspect, 1.0);
  vec2 p = vUv * aspectScale;

  if (ptrActive > 0.01 && u5.z > 0.5) {
    vec2 a = u1.zw * aspectScale;
    vec2 b = u1.xy * aspectScale;
    float d = segDist(p, a, b);
    float edgeNoise = vnoise(vUv * vec2(42.0, 26.0) + vec2(time * 0.15, -time * 0.11));
    float brushRad = (isMobile ? 0.068 : 0.044) * (0.88 + 0.24 * edgeNoise);
    float speedBoost = clamp(u2.w * 0.22, 0.0, 0.35);

    float core = smoothstep(brushRad * 0.92, 0.0, d);
    float halo = smoothstep(brushRad * 2.15, 0.0, d) * 0.42;
    float energy = (core * (0.72 + speedBoost) + halo) * ptrActive;

    exposure = max(exposure, clamp(energy * 1.12, 0.0, 1.0));
    frostPeak = max(frostPeak, clamp(core * 0.96 * ptrActive, 0.0, 1.0));
  }

  float strobeStr = u3.x;
  float strobeAge = u3.y;
  if (strobeStr > 0.01) {
    vec2 sc = u3.zw * aspectScale;
    float ds = length(p - sc);
    float ringR = strobeAge * 0.95;
    float ring = exp(-sq((ds - ringR) * 14.0)) * strobeStr * 0.72;
    float centerFlash = smoothstep(0.24, 0.0, ds) * strobeStr * 0.48;
    exposure = max(exposure, clamp(ring + centerFlash, 0.0, 1.0));
    ringStamp = max(ringStamp, clamp(ring * 1.1, 0.0, 1.0));
  }

  fragColor = vec4(clamp(exposure, 0.0, 1.0), clamp(frostPeak, 0.0, 1.0), clamp(ringStamp, 0.0, 1.0), 1.0);
}
`;

export const CYANOTYPE_MAIN_FRAG_GLSL = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec4 u0; // res.x, res.y, time, dt
uniform vec4 u1; // ptrX, ptrY, prevPtrX, prevPtrY
uniform vec4 u2; // lensX, lensY, lensAlpha, ptrSpeed
uniform vec4 u3; // strobeStrength, strobeAge, strobeX, strobeY
uniform vec4 u4; // scrollNorm, isMobile, reducedMotion, jaduStrength
uniform vec4 u5; // revealProgress, ptrActive, stampUvFlag, ambientSeed
uniform sampler2D uExposeTex;

float hash21(vec2 p) {
  vec2 q = fract(p * vec2(127.1, 311.7));
  q += dot(q, q + 34.53);
  return fract(q.x * q.y);
}

vec2 hash22(vec2 p) {
  vec2 q = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(q) * 43758.5453123);
}

float ign(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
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

float fbm5(vec2 p) {
  float sum = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.04 + vec2(13.7, -7.3);
    amp *= 0.50;
  }
  return sum;
}

float fbm3(vec2 p) {
  float sum = 0.0;
  float amp = 0.55;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.08 + vec2(-4.1, 11.2);
    amp *= 0.48;
  }
  return sum;
}

float paperFibers(vec2 pixel) {
  float cellSize = 112.0;
  vec2 cell = floor(pixel / cellSize);
  vec2 local = (pixel - cell * cellSize) / cellSize;
  vec2 r = hash22(cell + vec2(17.3, 9.1));
  if (r.x < 0.72) return 0.0;
  vec2 r2 = hash22(cell + vec2(41.7, 23.4));
  vec2 p0 = 0.14 + r2 * 0.72;
  float ang = r.y * 6.2831853;
  float len = 0.14 + fract(r.x * 13.7) * 0.24;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 q = local - p0;
  float t = clamp(dot(q, dir) / len, 0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float bend = sin(t * 3.14159) * (r.y - 0.5) * 0.09;
  float d = length(q - dir * (t * len) - nrm * bend) * cellSize;
  float alpha = smoothstep(0.65, 0.1, d) * smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.84, t);
  float density = mix(0.28, 0.52, fract(r2.x * 7.3));
  return alpha * density;
}

float fineDust(vec2 pixel) {
  float h1 = hash21(floor(pixel * 0.88) + vec2(3.7, 19.2));
  float speck = smoothstep(0.9945, 0.9994, h1) * 0.58;
  float h2 = hash21(floor(pixel * 0.45) + vec2(71.1, 12.8));
  float fleck = smoothstep(0.9990, 0.99985, h2) * 0.78;
  return clamp(speck + fleck, 0.0, 0.85);
}

float sq(float x) {
  return x * x;
}

vec3 cyanotypeRamp(float tIn) {
  float t = clamp(tIn, 0.0, 1.0);
  vec3 c0 = vec3(0.047, 0.075, 0.094);
  vec3 c1 = vec3(0.118, 0.263, 0.376);
  vec3 c2 = vec3(0.251, 0.384, 0.482);
  vec3 c3 = vec3(0.369, 0.569, 0.678);
  vec3 c4 = vec3(0.588, 0.800, 0.910);
  vec3 c5 = vec3(0.784, 0.863, 0.902);
  vec3 c6 = vec3(0.941, 0.933, 0.945);
  if (t < 0.22) return mix(c0, c1, t / 0.22);
  if (t < 0.48) return mix(c1, c2, (t - 0.22) / 0.26);
  if (t < 0.68) return mix(c2, c3, (t - 0.48) / 0.20);
  if (t < 0.85) return mix(c3, c4, (t - 0.68) / 0.17);
  if (t < 0.95) return mix(c4, c5, (t - 0.85) / 0.10);
  return mix(c5, c6, (t - 0.95) / 0.05);
}

vec3 evaluateScene(vec2 uv, vec2 pixel, vec2 res, float magBias) {
  float time = u0.z;
  float scroll = u4.x;
  bool isMobile = u4.y > 0.5;
  bool reduced = u4.z > 0.5;
  float jadu = u4.w;
  float strobeStr = u3.x;
  float strobeAge = u3.y;
  float aspect = res.x / max(res.y, 1.0);

  float driftT = reduced ? 0.0 : time * 0.036;
  vec2 parV = vec2(0.0, scroll * -0.055);
  vec2 parH = vec2(0.0, scroll * 0.035);

  vec2 voidP = uv * vec2(aspect, 1.0);
  float tonerMacro = fbm3(voidP * 2.6 + vec2(1.4, -0.9));
  float tonerGrain = vnoise(pixel * 0.22 + vec2(17.1, 4.3));
  float drumFine = vnoise(vec2(uv.x * 22.0, pixel.y * 0.55));
  float voidLuma = 0.068 + tonerMacro * 0.036 + (tonerGrain - 0.5) * 0.022 + (drumFine - 0.5) * 0.010;
  vec3 voidCol = vec3(voidLuma * 0.96, voidLuma * 1.00, voidLuma * 1.04);

  float grainHi = ign(pixel + vec2(13.0, 29.0));
  voidCol += vec3((grainHi - 0.5) * 0.048);

  float fold1Y = 0.188 + (vnoise(vec2(uv.x * 6.0, 1.2)) - 0.5) * 0.0022;
  float fold2Y = 0.785 + (vnoise(vec2(uv.x * 6.0, 9.4)) - 0.5) * 0.0022;
  float f1 = exp(-sq((uv.y - fold1Y) * res.y * 0.65));
  float f1s = exp(-sq((uv.y - (fold1Y + 1.8 / res.y)) * res.y * 0.55));
  float f2 = exp(-sq((uv.y - fold2Y) * res.y * 0.62));
  float f2s = exp(-sq((uv.y - (fold2Y + 1.8 / res.y)) * res.y * 0.52));
  voidCol += vec3(0.055) * (f1 * 0.68 + f2 * 0.52) - vec3(0.030) * (f1s + f2s);

  float edgeDist = length((uv - vec2(0.5, 0.48)) * vec2(1.22, 1.38));
  voidCol *= mix(1.04, 0.72, smoothstep(0.45, 1.15, edgeDist));

  float fibers = paperFibers(pixel);
  float dust = fineDust(pixel);
  voidCol = mix(voidCol, vec3(0.84, 0.87, 0.90), clamp(fibers * 0.42 + dust * 0.68, 0.0, 0.72));

  float vCenter = isMobile ? 0.495 : 0.492;
  float vHalfW = isMobile ? 0.242 : 0.129;
  float tornV = (vnoise(vec2(uv.y * 85.0, 2.7)) - 0.5) * 0.0014
    + (vnoise(vec2(uv.y * 260.0, 9.1)) - 0.5) * 0.0007;
  float distV = abs(uv.x - vCenter + tornV) - vHalfW;
  float pxW = 1.1 / res.x;
  float maskV = smoothstep(pxW, -pxW, distV);

  float tiltAngle = isMobile ? 0.020 : 0.039;
  float ct = cos(tiltAngle);
  float st = sin(tiltAngle);
  vec2 hPivot = vec2(0.50, isMobile ? 0.455 : 0.468);
  vec2 hRel = (uv - hPivot) * vec2(aspect, 1.0);
  vec2 hRot = vec2(hRel.x * ct - hRel.y * st, hRel.x * st + hRel.y * ct);
  float hHalfH = isMobile ? 0.145 : 0.175;
  float tornH = (vnoise(vec2(hRot.x * 54.0, 14.3)) - 0.5) * 0.0016
    + (vnoise(vec2(hRot.x * 190.0, 4.9)) - 0.5) * 0.0008;
  float distH = abs(hRot.y + tornH) - hHalfH;
  float pxH = 1.15 / res.y;
  float maskH = smoothstep(pxH, -pxH, distH);

  float crossMask = max(maskV, maskH);
  float dropShadowH = smoothstep(0.016, 0.0, max(distH, 0.0)) * (1.0 - maskH) * 0.36;
  float dropShadowV = smoothstep(0.010, 0.0, max(distV, 0.0)) * (1.0 - maskV) * 0.24;

  vec2 pV = (uv + parV) * vec2(aspect * 1.45, 1.45);
  vec2 wV = vec2(
    fbm5(pV * 1.35 + vec2(driftT * 0.8, 3.1)),
    fbm5(pV * 1.35 + vec2(7.4, -driftT * 0.65))
  );
  float flowV = fbm5(pV * 1.85 + (wV - vec2(0.5)) * 2.15 + vec2(2.2, 5.7));
  float ridgeV = 1.0 - abs(flowV * 2.0 - 1.0);
  float edgeLightV = smoothstep(0.46, 0.08, abs(uv.x - (vCenter - vHalfW * 0.78)) / max(vHalfW, 0.01));
  float topPocket = exp(-length((uv - vec2(vCenter + 0.025, 0.14)) * vec2(7.2, 4.4)) * 1.25);
  float botPocket = exp(-length((uv - vec2(vCenter + 0.032, 0.81)) * vec2(6.8, 4.2)) * 1.18);
  float emV = mix(flowV, ridgeV, 0.28) * 0.76 + edgeLightV * 0.22 - topPocket * 0.38 - botPocket * 0.34;
  float leftRimV = smoothstep(vHalfW * 0.26, 0.0, abs(uv.x - (vCenter - vHalfW * 0.84)));
  emV += leftRimV * 0.24 * (0.42 + 0.58 * flowV);

  vec2 pH = (hRot + parH) * vec2(1.25, 1.9);
  vec2 wH = vec2(
    fbm5(pH * 1.18 + vec2(-driftT * 0.7, 9.2)),
    fbm5(pH * 1.18 + vec2(4.6, driftT * 0.55))
  );
  float flowH = fbm5(pH * 1.58 + (wH - vec2(0.5)) * 2.4 + vec2(11.3, 1.9));
  float upperMistH = smoothstep(0.08, -0.17, hRot.y + (flowH - 0.5) * 0.24);
  float darkBandLow = smoothstep(-0.02, 0.16, hRot.y + (flowH - 0.5) * 0.18);
  float wingL = exp(-sq((uv.x - 0.06) * 4.4) - sq((hRot.y + 0.07) * 5.2));
  float wingR = exp(-sq((uv.x - 0.90) * 4.2) - sq((hRot.y + 0.04) * 5.0));
  float darkSwirlL = exp(-sq((uv.x - 0.18) * 5.2) - sq((hRot.y - 0.06) * 6.5));
  float darkSwirlR = exp(-sq((uv.x - 0.79) * 5.0) - sq((hRot.y - 0.02) * 6.2));
  float emH = flowH * 0.58 + upperMistH * 0.30 + wingL * 0.15 + wingR * 0.16
    - darkBandLow * 0.32 - darkSwirlL * 0.36 - darkSwirlR * 0.34;

  float overlapMask = maskH * maskV;
  float seamEdgeH = smoothstep(0.009, 0.0, abs(distH)) * maskV;
  float seamEdgeV = smoothstep(0.008, 0.0, abs(distV)) * maskH;
  float emulsion = mix(emV, emH + 0.024, maskH);
  emulsion += overlapMask * 0.015;
  emulsion = emulsion - seamEdgeH * 0.055 + seamEdgeV * 0.025;
  emulsion = clamp(smoothstep(0.10, 0.94, emulsion) * 0.84, 0.0, 1.0);

  float poolMain = length((uv - vec2(0.50, isMobile ? 0.465 : 0.495)) * vec2(isMobile ? 2.1 : 2.9, isMobile ? 5.4 : 6.2));
  float poolSub = length((uv - vec2(isMobile ? 0.56 : 0.61, isMobile ? 0.56 : 0.61)) * vec2(4.2, 7.6));
  float shadowPool = max(smoothstep(1.05, 0.12, poolMain), smoothstep(0.95, 0.15, poolSub) * 0.85);
  emulsion *= mix(1.0, 0.38, shadowPool * 0.88);

  vec4 uvSample = textureLod(uExposeTex, vec2(uv.x, 1.0 - uv.y), 0.0);
  float uvExp = uvSample.r;
  float uvFrost = uvSample.g;
  float uvRing = uvSample.b;

  emulsion = clamp(emulsion + uvExp * 0.78 + uvFrost * 0.32, 0.0, 1.0);

  if (strobeStr > 0.01) {
    vec2 sc = u3.zw * vec2(aspect, 1.0);
    float ds = length(voidP - sc);
    float flashRing = exp(-sq((ds - strobeAge * 1.15) * 18.0)) * strobeStr;
    emulsion = clamp(emulsion + strobeStr * 0.24 + flashRing * 0.58, 0.0, 1.0);
    voidCol += vec3(0.06, 0.10, 0.13) * (strobeStr * 0.35 + flashRing * 0.55);
  }

  if (jadu > 0.01) {
    float wave = 0.5 + 0.5 * sin(uv.x * 16.0 - time * 5.2 + sin(uv.y * 8.0) * 1.4);
    emulsion = clamp(emulsion + wave * jadu * 0.28, 0.0, 1.0);
  }

  vec2 stippleCoord = pixel * (magBias > 0.0 ? 0.88 : 1.0);
  float dither1 = ign(stippleCoord);
  float dither2 = hash21(floor(stippleCoord * 0.52) + vec2(21.4, 7.9));
  float dither3 = hash21(floor(stippleCoord * 0.33) + vec2(5.1, 33.7));
  float ditherMix = dither1 * 0.34 + dither2 * 0.44 + dither3 * 0.22 - 0.5;
  float midToneWeight = 0.62 + 1.05 * (1.0 - abs(emulsion * 2.0 - 1.0));
  float stippleAmt = (0.42 + uvExp * 0.24) * midToneWeight;

  float hatchNoise = 0.45 + 0.55 * vnoise(pixel * 0.14);
  float diagA = sin((pixel.x + pixel.y) * 1.15);
  float diagB = sin((pixel.x - pixel.y) * 1.15);
  float hatchBand = smoothstep(0.18, 0.36, emulsion) * smoothstep(0.72, 0.50, emulsion);
  float hatch = (diagA * 0.55 + diagB * 0.45) * 0.015 * hatchBand * hatchNoise;

  float eDithered = clamp(emulsion + ditherMix * stippleAmt + hatch, 0.0, 1.0);
  vec3 emCol = cyanotypeRamp(eDithered);

  float capillary = exp(-sq((emulsion - 0.62) * 12.0));
  emCol = mix(emCol, emCol * vec3(0.84, 0.93, 1.02), capillary * 0.22);

  float frostGrain = step(0.32 - uvFrost * 0.24, hash21(floor(pixel * 0.75) + vec2(3.3, 41.7)));
  emCol = mix(emCol, vec3(0.941, 0.933, 0.945), clamp(uvFrost * 0.72 * frostGrain + uvRing * 0.35, 0.0, 0.88));

  emCol += vec3(0.068, 0.082, 0.092) * (f1 * 0.45 + f2 * 0.42);
  emCol = mix(emCol, vec3(0.91, 0.93, 0.95), clamp(dust * 0.48 + fibers * 0.24, 0.0, 0.52));

  float bevelH = smoothstep(0.0028, 0.0, abs(distH)) * maskH;
  float bevelV = smoothstep(0.0024, 0.0, abs(distV)) * maskV * (1.0 - maskH);
  emCol += vec3(0.08, 0.11, 0.13) * (bevelH * 0.52 + bevelV * 0.45);

  vec3 shadowedVoid = voidCol * (1.0 - max(dropShadowH, dropShadowV));
  vec3 col = mix(shadowedVoid, emCol, crossMask);

  if (strobeStr > 0.05) {
    float cornerDist = min(
      min(length(uv - vec2(0.06, 0.16)), length(uv - vec2(0.94, 0.16))),
      min(length(uv - vec2(0.06, 0.84)), length(uv - vec2(0.94, 0.84)))
    );
    if (cornerDist < 0.024) {
      float localA = min(abs(uv.x - 0.06), abs(uv.x - 0.94)) * res.x;
      float localB = min(abs(uv.y - 0.16), abs(uv.y - 0.84)) * res.y;
      float crossArm = max(
        smoothstep(0.8, 0.0, localA) * smoothstep(11.0, 8.0, localB),
        smoothstep(0.8, 0.0, localB) * smoothstep(11.0, 8.0, localA)
      );
      col = mix(col, vec3(0.71, 0.86, 0.94), crossArm * strobeStr * 0.72);
    }
  }

  float scrollFade = smoothstep(0.45, 1.18, scroll);
  col = mix(col, vec3(0.067, 0.075, 0.082), scrollFade * 0.86);
  return col;
}

void main() {
  vec2 res = max(u0.xy, vec2(1.0));
  vec2 pixel = vUv * res;
  vec3 col = evaluateScene(vUv, pixel, res, 0.0);

  float lensAlpha = u2.z;
  bool isMobile = u4.y > 0.5;
  if (lensAlpha > 0.01 && !isMobile) {
    vec2 lCenter = u2.xy * res;
    vec2 delta = pixel - lCenter;
    float dist = length(delta);
    float radius = 27.0;

    if (dist < radius + 8.0) {
      float nDist = dist / radius;
      float glassShadow = smoothstep(radius + 7.5, radius - 1.0, dist) * (1.0 - smoothstep(radius, radius - 1.0, dist));
      col *= (1.0 - glassShadow * 0.42 * lensAlpha);

      if (dist <= radius + 2.5) {
        vec2 dir = delta / max(dist, 0.001);
        float warp = 1.0 - 0.19 * (1.0 - nDist * nDist * 0.55);
        vec2 refrUv = (lCenter + delta * warp) / res;

        float rimBand = smoothstep(radius - 4.2, radius - 0.6, dist) * smoothstep(radius + 2.2, radius - 0.2, dist);
        vec2 chromaShift = vec2((1.6 + rimBand * 1.9 + u3.x * 1.6)) / res;

        vec3 glassCol = evaluateScene(refrUv, refrUv * res, res, 1.0);
        if (rimBand > 0.02) {
          vec3 sR = evaluateScene(refrUv + dir * chromaShift, (refrUv + dir * chromaShift) * res, res, 1.0);
          vec3 sB = evaluateScene(refrUv - dir * chromaShift, (refrUv - dir * chromaShift) * res, res, 1.0);
          glassCol = vec3(sR.r * 1.06, glassCol.g, sB.b * 1.12);
        }

        glassCol = glassCol * 1.14 + vec3(0.055, 0.088, 0.112);
        float spec = pow(max(0.0, dot(dir, normalize(vec2(-0.68, -0.73)))), 5.0) * smoothstep(0.55, 0.96, nDist);
        glassCol += vec3(0.72, 0.86, 0.94) * spec * 0.34;

        float chH = smoothstep(0.85, 0.0, abs(delta.y)) * smoothstep(radius - 3.5, radius - 6.0, dist);
        float chV = smoothstep(0.85, 0.0, abs(delta.x)) * smoothstep(radius - 3.5, radius - 6.0, dist);
        glassCol = mix(glassCol, vec3(0.94, 0.96, 0.98), max(chH, chV) * 0.58);

        float innerEdge = smoothstep(radius - 1.7, radius - 0.5, dist) * smoothstep(radius + 0.6, radius - 0.4, dist);
        float outerWarm = smoothstep(radius - 0.2, radius + 0.9, dist) * smoothstep(radius + 2.1, radius + 0.8, dist);
        glassCol = mix(glassCol, vec3(0.76, 0.88, 0.95), innerEdge * 0.92);
        glassCol = mix(glassCol, vec3(0.92, 0.81, 0.68), outerWarm * 0.64);

        float insideMask = smoothstep(radius + 1.4, radius - 0.6, dist);
        col = mix(col, glassCol, insideMask * lensAlpha);
      }
    }
  }

  fragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`;

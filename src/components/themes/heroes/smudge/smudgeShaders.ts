/**
 * smudgeShaders.ts — Dual-backend shader source for pnil.me/smudge (Ink Smudge).
 *
 * Implements a 3-pass real-time liquid-ink advection & cotton-rag poster engine:
 *   Pass A (Velocity)  — Ping-pong signed velocity field with ambient S-flow curl,
 *                        pointer drag impulse splats, and radial click shockwaves.
 *   Pass B (Pigment)   — Ping-pong ink/heat/mist trail advection back-traced along
 *                        Pass A velocity so dragging physically smears wet pigment
 *                        across archival paper and slowly heals over ~5 seconds.
 *   Pass C (Composite) — Full-resolution archival cotton-rag paper (grain, creases,
 *                        curved cotton fiber hairs, edge vignette), analytical 3-ribbon
 *                        S-curve molten ink river anchored to `suwupnil`'s bottom-right
 *                        strokes, 4-stage thermal ramp (#848997 → #0B0C0F → #ED7B4F/
 *                        #EC5F33/#E3341B → #CC1239), pale lint specks inside obsidian,
 *                        silkscreen stipple feather, and floating molten liquid-glass
 *                        droplet lens with Snell refraction, Fresnel specular & RGB split.
 *
 * Strict WebGPU validation safety:
 *   Every texture lookup uses textureSampleLevel(..., 0.0) so no texture sample
 *   ever runs inside non-uniform control flow across Dawn/Tint/Metal/Vulkan.
 */

export const SMUDGE_WGSL_SIM = /* wgsl */ `
struct SimParams {
  resolution : vec2f,
  invRes     : vec2f,
  pointer    : vec2f,
  pointerVel : vec2f,
  clickPos   : vec2f,
  anchor     : vec2f,
  time       : f32,
  dt         : f32,
  pointerDown: f32,
  pointerAct : f32,
  clickAge   : f32,
  clickStr   : f32,
  flare      : f32,
  jadu       : f32,
  aspect     : f32,
  speed      : f32,
  pad0       : f32,
  pad1       : f32,
};

@group(0) @binding(0) var<uniform> u : SimParams;
@group(0) @binding(1) var samp       : sampler;
@group(0) @binding(2) var prevVelTex : texture_2d<f32>;
@group(0) @binding(3) var prevPigTex : texture_2d<f32>;

struct VsOut {
  @builtin(position) pos : vec4f,
  @location(0) uv        : vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid : u32) -> VsOut {
  let verts = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  var out : VsOut;
  let p = verts[vid];
  out.pos = vec4f(p, 0.0, 1.0);
  // Top-left UV origin (0,0 top-left -> 1,1 bottom-right) matching DOM coords
  out.uv = vec2f((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5);
  return out;
}

fn hash21(p_in : vec2f) -> f32 {
  var p = fract(p_in * vec2f(123.34, 456.21));
  p = p + dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn vnoise(p : vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn curlFlow(p : vec2f, t : f32) -> vec2f {
  let e = 0.06;
  let n1 = vnoise(p + vec2f(0.0, e) + vec2f(t * 0.08, -t * 0.06));
  let n2 = vnoise(p - vec2f(0.0, e) + vec2f(t * 0.08, -t * 0.06));
  let n3 = vnoise(p + vec2f(e, 0.0) + vec2f(-t * 0.05, t * 0.09));
  let n4 = vnoise(p - vec2f(e, 0.0) + vec2f(-t * 0.05, t * 0.09));
  return vec2f((n1 - n2) / (2.0 * e), -(n3 - n4) / (2.0 * e));
}

fn encodeVel(v : vec2f) -> vec2f {
  return clamp(v * 0.35 + (128.0 / 255.0), vec2f(0.0), vec2f(1.0));
}

fn decodeVel(c : vec2f) -> vec2f {
  let d = (c - (128.0 / 255.0)) / 0.35;
  return select(d, vec2f(0.0), length(d) < 0.018);
}

@fragment
fn fs_velocity(in : VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let raw = textureSampleLevel(prevVelTex, samp, uv, 0.0);
  var vel = decodeVel(raw.xy);

  // Mild spatial diffusion so dragged wakes widen softly like wet oil paint
  let ox = vec2f(u.invRes.x * 1.4, 0.0);
  let oy = vec2f(0.0, u.invRes.y * 1.4);
  let vL = decodeVel(textureSampleLevel(prevVelTex, samp, uv - ox, 0.0).xy);
  let vR = decodeVel(textureSampleLevel(prevVelTex, samp, uv + ox, 0.0).xy);
  let vU = decodeVel(textureSampleLevel(prevVelTex, samp, uv - oy, 0.0).xy);
  let vD = decodeVel(textureSampleLevel(prevVelTex, samp, uv + oy, 0.0).xy);
  vel = mix(vel, (vL + vR + vU + vD) * 0.25, 0.14);

  // Viscous decay (stays alive slightly longer when dragging)
  let decay = mix(0.915, 0.945, u.pointerDown);
  vel = vel * decay;

  // Pointer drag / glide impulse splat
  let diff = (uv - u.pointer) * vec2f(u.aspect, 1.0);
  let d2 = dot(diff, diff);
  let brushR = mix(0.088, 0.135, u.pointerDown);
  let splat = exp(-d2 / (brushR * brushR));
  let gain = mix(0.55, 1.45, u.pointerDown) * u.pointerAct;
  let pVel = clamp(u.pointerVel * vec2f(1.0, 1.0), vec2f(-2.8), vec2f(2.8));
  vel = vel + pVel * splat * gain * (u.dt * 18.0);

  // Ambient subtle curl breathe inside the lower-right ink region
  let c = curlFlow(uv * 3.6, u.time) * 0.012;
  let inkMask = smoothstep(0.32, 0.85, uv.x) * smoothstep(0.35, 0.88, uv.y);
  vel = vel + c * inkMask * (1.0 + u.jadu * 0.6);

  // Click radial shockwave impulse
  if (u.clickStr > 0.005) {
    let cd = (uv - u.clickPos) * vec2f(u.aspect, 1.0);
    let r = max(length(cd), 0.0005);
    let shockR = u.clickAge * 0.72;
    let ring = exp(-abs(r - shockR) * 26.0) * sin((r - shockR) * 42.0 + 1.2);
    vel = vel + (cd / r) * ring * u.clickStr * 1.15;
  }

  vel = clamp(vel, vec2f(-1.42), vec2f(1.42));
  let energy = clamp(length(vel) * 0.85 + splat * u.pointerAct * 0.25, 0.0, 1.0);
  return vec4f(encodeVel(vel), energy, 1.0);
}

@fragment
fn fs_pigment(in : VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let vel = decodeVel(textureSampleLevel(prevVelTex, samp, uv, 0.0).xy);

  // Back-trace advection along velocity + gentle curl drift
  let drift = curlFlow(uv * 4.4, u.time * 0.75) * 0.0006;
  let advUV = clamp(uv - vel * u.dt * 0.175 + drift, vec2f(0.001), vec2f(0.999));
  let prev = textureSampleLevel(prevPigTex, samp, advUV, 0.0);

  // Slow self-healing decay so wild smears gracefully return to clean rag paper
  let heal = mix(0.986, 0.993, u.pointerDown);
  var obs = prev.r * heal;
  var heat = prev.g * mix(0.978, 0.988, u.pointerDown);
  var mist = prev.b * 0.984;
  var wet = prev.a * 0.972;

  // Compute distance from pointer & whether pointer crosses/pulls from the ink zone
  let pd = (uv - u.pointer) * vec2f(u.aspect, 1.0);
  let pDist2 = dot(pd, pd);
  let bRad = mix(0.052, 0.088, u.pointerDown);
  let brush = exp(-pDist2 / (bRad * bRad));
  let speedFactor = smoothstep(0.03, 0.85, u.speed);

  // Source pigment availability near the ink river & suwupnil terminals
  let nearInk = smoothstep(u.anchor.x - 0.18, u.anchor.x + 0.16, u.pointer.x)
              * smoothstep(u.anchor.y - 0.12, u.anchor.y + 0.25, u.pointer.y);
  let dragPull = u.pointerDown * 0.9 + nearInk * speedFactor * 0.85;

  // Fine splatter jitter for organic brush drag
  let n = vnoise(uv * 38.0 + vec2f(u.time * 1.3, -u.time * 0.9));
  let brushTex = brush * (0.65 + 0.55 * n);

  obs = obs + brushTex * dragPull * nearInk * 0.24;
  heat = heat + brushTex * (speedFactor * 0.22 + u.pointerDown * 0.26) * (0.35 + nearInk * 0.65);
  mist = mist + brushTex * speedFactor * 0.16 * (1.0 - nearInk * 0.35);
  wet = wet + brush * (u.pointerAct * (speedFactor * 0.55 + u.pointerDown * 0.85));

  // Click shockwave pigment splash
  let cd = (uv - u.clickPos) * vec2f(u.aspect, 1.0);
  let r = length(cd);
  let shockR = u.clickAge * 0.72;
  let splash = exp(-abs(r - shockR) * 32.0) * u.clickStr;
  heat = heat + splash * 0.34;
  mist = mist + splash * 0.14;
  wet = wet + splash * 0.5;

  return vec4f(
    clamp(obs, 0.0, 1.0),
    clamp(heat, 0.0, 1.0),
    clamp(mist, 0.0, 1.0),
    clamp(wet, 0.0, 1.0)
  );
}
`;

export const SMUDGE_WGSL_COMP = /* wgsl */ `
struct CompParams {
  resolution  : vec2f,
  pointer     : vec2f,
  pointerVel  : vec2f,
  lensPos     : vec2f,
  lensVel     : vec2f,
  clickPos    : vec2f,
  anchor      : vec2f,
  handleSize  : vec2f,
  time        : f32,
  aspect      : f32,
  pointerAct  : f32,
  pointerDown : f32,
  speed       : f32,
  clickAge    : f32,
  clickStr    : f32,
  flare       : f32,
  jadu        : f32,
  isMobile    : f32,
  reduced     : f32,
  pad0        : f32,
};

@group(0) @binding(0) var<uniform> u : CompParams;
@group(0) @binding(1) var samp       : sampler;
@group(0) @binding(2) var velTex     : texture_2d<f32>;
@group(0) @binding(3) var pigTex     : texture_2d<f32>;

struct VsOut {
  @builtin(position) pos : vec4f,
  @location(0) uv        : vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid : u32) -> VsOut {
  let verts = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  var out : VsOut;
  let p = verts[vid];
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5);
  return out;
}

// ── Fast deterministic hashes & noise ──
fn hash21(p_in : vec2f) -> f32 {
  var p = fract(p_in * vec2f(123.34, 456.21));
  p = p + dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn hash22(p_in : vec2f) -> vec2f {
  var p = vec3f(p_in.x, p_in.y, p_in.x) * vec3f(0.1031, 0.1030, 0.0973);
  p = p + dot(p, p.yzx + 33.33);
  return fract((p.xx + p.yz) * p.zy);
}

fn vnoise(p : vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(p_in : vec2f) -> f32 {
  var p = p_in;
  var sum = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 4; i = i + 1) {
    sum = sum + amp * vnoise(p);
    p = rot * p * 2.03 + vec2f(17.1, 31.7);
    amp = amp * 0.5;
  }
  return sum;
}

fn smin(a : f32, b : f32, k : f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn decodeVel(c : vec2f) -> vec2f {
  return (c - 0.5) / 0.35;
}

// ── Quadratic Bezier SDF returning (distance, param t) ──
fn sdQuadBezier(pos : vec2f, A : vec2f, B : vec2f, C : vec2f) -> vec2f {
  let a = B - A;
  let b = A - 2.0 * B + C;
  let c = a * 2.0;
  let d = A - pos;
  let bb = max(dot(b, b), 1e-6);
  let kk = 1.0 / bb;
  let kx = kk * dot(a, b);
  let ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  let kz = kk * dot(d, a);

  let p = ky - kx * kx;
  let p3 = p * p * p;
  let q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  let h = q * q + 4.0 * p3;

  var res = 0.0;
  var tOut = 0.0;
  if (h >= 0.0) {
    let sh = sqrt(h);
    let x = (vec2f(sh, -sh) - q) * 0.5;
    let uv = sign(x) * pow(abs(x), vec2f(1.0 / 3.0));
    let t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    let qv = d + (c + b * t) * t;
    res = dot(qv, qv);
    tOut = t;
  } else {
    let z = sqrt(max(-p, 1e-6));
    let v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    let m = cos(v);
    let n = sin(v) * 1.732050808;
    let t3 = clamp(vec3f(m + m, -n - m, n - m) * z - kx, vec3f(0.0), vec3f(1.0));
    let qx = d + (c + b * t3.x) * t3.x;
    let dx = dot(qx, qx);
    let qy = d + (c + b * t3.y) * t3.y;
    let dy = dot(qy, qy);
    if (dx < dy) {
      res = dx;
      tOut = t3.x;
    } else {
      res = dy;
      tOut = t3.y;
    }
  }
  return vec2f(sqrt(max(res, 0.0)), tOut);
}

// ── Cotton fiber hair SDF inside a tiled cell (ultra-thin archival threads) ──
fn fiberLayer(uv : vec2f, scale : f32, seedOffset : f32, thresh : f32) -> f32 {
  let p = uv * vec2f(u.aspect, 1.0) * scale;
  let cell = floor(p);
  let f = fract(p) - 0.5;
  let rnd = hash22(cell + seedOffset);
  let presence = step(thresh, rnd.x);
  let ang = rnd.y * 6.2831853;
  let ca = cos(ang);
  let sa = sin(ang);
  let rp = mat2x2<f32>(ca, -sa, sa, ca) * (f - (rnd - 0.5) * 0.22);
  let len = 0.085 + 0.11 * hash21(cell + seedOffset + 7.3);
  let curve = (hash21(cell + seedOffset + 19.1) - 0.5) * 0.14;
  let x = clamp(rp.x, -len, len);
  let yCurve = curve * (x * x) / max(len * len, 0.01);
  let d = length(vec2f(rp.x - x, rp.y - yCurve));
  let thick = 0.0042 + 0.0028 * rnd.y;
  return presence * (1.0 - smoothstep(thick, thick + 0.0085, d));
}

// ── Circular sub-pixel dust / lint fleck layer (zero square grid pixels!) ──
fn speckLayer(uv : vec2f, gridScale : vec2f, seedOffset : f32, thresh : f32, minR : f32, maxR : f32) -> f32 {
  let gp = uv * gridScale;
  let cell = floor(gp);
  let f = fract(gp) - 0.5;
  let rnd = hash22(cell + seedOffset);
  let on = step(thresh, rnd.x);
  let off = (hash22(cell + seedOffset + 23.7) - 0.5) * 0.52;
  let dv = (f - off) * vec2f(u.aspect * (gridScale.y / max(gridScale.x, 1.0)), 1.0);
  let r = mix(minR, maxR, rnd.y);
  let d = length(dv);
  return on * (1.0 - smoothstep(r * 0.45, r, d)) * (0.45 + 0.55 * hash21(cell + seedOffset + 5.1));
}

// ── Archival warm cotton-rag paper texture ──
fn renderPaper(uv : vec2f) -> vec3f {
  // Base warm-neutral cotton rag (#E3E2DE center -> #D9D8D3 edges)
  let baseLight = vec3f(0.892, 0.888, 0.874);
  let baseWarm  = vec3f(0.854, 0.850, 0.836);
  let pA = uv * vec2f(u.aspect, 1.0);

  let coarse = fbm(pA * 3.1 + vec2f(1.2, 4.7));
  let fine = vnoise(pA * 76.0);
  let micro = vnoise(pA * 240.0);

  var col = mix(baseWarm, baseLight, smoothstep(0.22, 0.78, coarse));
  col = col + (fine - 0.5) * 0.022;
  col = col + (micro - 0.5) * 0.016;

  // Tactile vertical & diagonal paper creases (signature of reference.png!)
  let c1x = uv.x - 0.43 + sin(uv.y * 5.2 + 0.4) * 0.018 + (fbm(uv * vec2f(4.0, 9.0)) - 0.5) * 0.028;
  let crease1 = exp(-c1x * c1x / 0.00018);
  let crease1Hi = exp(-(c1x - 0.012) * (c1x - 0.012) / 0.00012);

  let c2 = (uv.x * 0.62 + uv.y * 0.78) - 0.86 + (fbm(pA * 4.5 + 9.2) - 0.5) * 0.035;
  let crease2 = exp(-c2 * c2 / 0.00032) * smoothstep(0.18, 0.85, uv.x);

  // Subtle top-right horizontal fold crease
  let c3 = uv.y - 0.29 + (uv.x - 0.6) * 0.08 + (fbm(pA * 3.8 + 2.1) - 0.5) * 0.022;
  let crease3 = exp(-c3 * c3 / 0.00014) * smoothstep(0.55, 0.92, uv.x);

  col = col - vec3f(0.042, 0.042, 0.039) * crease1;
  col = col + vec3f(0.022, 0.021, 0.019) * crease1Hi;
  col = col - vec3f(0.028, 0.028, 0.026) * crease2;
  col = col - vec3f(0.024, 0.024, 0.022) * crease3;

  // Whisper-thin sparse cotton fiber hairs (never thick dashes)
  let f1 = fiberLayer(uv, 14.0, 3.1, 0.955);
  let f2 = fiberLayer(uv, 22.0, 14.7, 0.972);
  let fiber = max(f1, f2 * 0.75);
  col = mix(col, vec3f(0.24, 0.235, 0.25), fiber * 0.24);

  // Subtle round organic paper flecks (no grid squares!)
  let pit = speckLayer(uv, vec2f(58.0, 38.0), 33.4, 0.925, 0.028, 0.055);
  col = col - vec3f(0.075, 0.072, 0.070) * pit;
  let paleFleck = speckLayer(uv, vec2f(42.0, 28.0), 91.2, 0.94, 0.035, 0.07);
  col = col + vec3f(0.045, 0.044, 0.040) * paleFleck;

  // Subtle dusty edge vignette (keeps bottom-left contact crisp and open)
  let edge = length((uv - vec2f(0.5, 0.5)) * vec2f(1.08, 1.04));
  let vig = smoothstep(0.45, 0.92, edge);
  col = col * (1.0 - vig * 0.08);

  // Subtle top editorial print rule under header matching reference.png
  let ruleY = u.resolution.y * 0.09;
  let ruleMask = exp(-abs(uv.y * u.resolution.y - 64.0) * 1.45);
  if (ruleY > 10.0) {
    col = mix(col, col - vec3f(0.05), ruleMask * 0.42);
  }

  return col;
}

// ── Render the entire scene (paper + 3-ribbon S-curve + dragged pigment) at arbitrary UV ──
fn sampleScene(uv : vec2f) -> vec3f {
  let rawVel = decodeVel(textureSampleLevel(velTex, samp, uv, 0.0).xy);
  let pig = textureSampleLevel(pigTex, samp, uv, 0.0);

  // Soft paper ground
  let paper = renderPaper(uv);

  // Ambient liquid breathe + velocity advection warp
  let tAnim = u.time * (1.0 - u.reduced);
  let breathe = sin(tAnim * 0.85 + uv.y * 3.2) * 0.0042 * (1.0 + u.jadu * 0.7);
  let breathe2 = cos(tAnim * 0.65 + uv.x * 2.8) * 0.0034;
  let flowWarp = rawVel * 0.054 * (1.0 + u.pointerDown * 0.5);

  // Subtle click shockwave displacement
  var shockDisp = vec2f(0.0);
  var shockHeat = 0.0;
  if (u.clickStr > 0.004) {
    let cd = (uv - u.clickPos) * vec2f(u.aspect, 1.0);
    let r = max(length(cd), 0.0005);
    let shockR = u.clickAge * 0.72;
    let ring = exp(-abs(r - shockR) * 28.0);
    shockDisp = (cd / r) * ring * sin((r - shockR) * 38.0) * u.clickStr * 0.022;
    shockHeat = ring * u.clickStr * (0.55 + u.flare * 0.6);
  }

  let wuv = uv - flowWarp + shockDisp + vec2f(breathe, breathe2);

  // Dynamic anchor anchored directly to bottom-right strokes of 'suwupnil'
  let hw = max(u.handleSize.x, 0.22);
  let ax = u.anchor.x;
  let ay = u.anchor.y;
  let isMob = u.isMobile;

  // Fine continuous airbrush paper-tooth grain (no coarse static!)
  let grainFine = vnoise(wuv * vec2f(u.aspect, 1.0) * 190.0);
  let grainCoarse = vnoise(wuv * vec2f(u.aspect, 1.0) * 44.0);
  let airGrain = (grainFine - 0.5) * 0.008 + (grainCoarse - 0.5) * 0.010;

  // ── THREE PARALLEL MOLTEN S-CURVE RIBBONS (exact reference.png anatomy) ──
  // Ribbons emerge straight DOWN out of p/n/i/l stems, curl through a smooth U-belly,
  // and sweep gracefully up-right with ZERO flat horizontal shelf!
  let p = vec2f(wuv.x, wuv.y);

  // Ribbon 1 (Leftmost: pours straight down from 'n' stem -> curves down-right)
  let r1A = vec2f(ax - hw * mix(0.11, 0.13, isMob), ay - 0.018);
  let r1B = vec2f(ax - hw * mix(0.08, 0.09, isMob), ay + mix(0.24, 0.19, isMob));
  let r1C = vec2f(mix(0.76, 0.68, isMob), 1.08);
  let b1 = sdQuadBezier(p, r1A, r1B, r1C);

  // Ribbon 2 (Middle: pours straight down from 'i' stem -> curves with deep crimson under-bleed)
  let r2A = vec2f(ax + hw * mix(0.04, 0.03, isMob), ay - 0.020);
  let r2B = vec2f(ax + hw * mix(0.09, 0.11, isMob), ay + mix(0.21, 0.16, isMob));
  let r2C = vec2f(mix(0.96, 0.94, isMob), 1.07);
  let b2 = sdQuadBezier(p, r2A, r2B, r2C);

  // Ribbon 3 (Outer Right Molten Crest: drops from 'l' stem -> U-belly -> sweeps UP-RIGHT to right edge!)
  let r3A = vec2f(ax + hw * mix(0.18, 0.19, isMob), ay - 0.022);
  let r3B = vec2f(ax + hw * mix(0.25, 0.28, isMob), ay + mix(0.22, 0.16, isMob));
  let r3C = vec2f(1.06, mix(0.41, 0.56, isMob));
  let b3 = sdQuadBezier(p, r3A, r3B, r3C);

  // Smooth upper boundary of the sweeping right-side wave (follows r3C upward above baseline!)
  let waveStart = r3A.x - 0.02;
  let waveSpan = max(1.02 - waveStart, 0.15);
  let xt = clamp((p.x - waveStart) / waveSpan, 0.0, 1.0);
  // Belly drops smoothly down near xt=0.22 then curves UP smoothly to y=0.43 at right border
  let bellyDrop = sin(xt * 3.14159) * mix(0.09, 0.055, isMob);
  let upperCurve = mix(ay + 0.015, mix(0.43, 0.57, isMob), pow(xt, 1.35)) + bellyDrop;

  // Lower-right obsidian pool contour
  let poolEdge = mix(vec2f(0.89, 0.89), vec2f(0.82, 0.91), isMob);
  let poolDist = length((p - poolEdge) * vec2f(0.76, 1.0)) - mix(0.35, 0.34, isMob);

  // Tapered ribbon widths: slender at letter stems, lush & wide into the lower pool
  let w1 = mix(0.010, mix(0.105, 0.088, isMob), pow(b1.y, 0.82));
  let w2 = mix(0.012, mix(0.135, 0.115, isMob), pow(b2.y, 0.78));
  let w3 = mix(0.014, mix(0.068, 0.055, isMob), pow(b3.y, 0.72));

  let d1 = b1.x - w1;
  let d2 = b2.x - w2;
  let d3 = b3.x - w3;

  // Local letter-origin mask ONLY around the stems (never cuts across the right-hand rising wave!)
  let rightRise = smoothstep(r3A.x - 0.02, r3A.x + 0.16, p.x);
  let stemTopMask = smoothstep(ay - 0.045, ay + 0.006, p.y);
  let topMask = max(stemTopMask, rightRise);

  // Keep bottom-left contact zone clean cotton paper (strictly right of x=0.35 near bottom)
  let leftGuard = smoothstep(mix(0.34, 0.08, isMob), mix(0.50, 0.28, isMob), wuv.x + (1.0 - wuv.y) * 0.18);

  // Organic fluid edge wobble using domain-warped fbm
  let edgeNoise = (fbm(p * vec2f(u.aspect, 1.0) * 6.0 + vec2f(tAnim * 0.05, -tAnim * 0.04)) - 0.5) * 0.022;
  let coreD = smin(smin(d1, d2, 0.032), smin(d3, poolDist, 0.058), 0.045) + edgeNoise * 0.5;

  // Smooth obsidian fill strictly beneath the rising right-side U-curve (zero horizontal shelf!)
  let underR3Mask = smoothstep(upperCurve - 0.012 + edgeNoise, upperCurve + 0.075, p.y)
                  * smoothstep(waveStart, waveStart + 0.12, p.x);
  let baseInkD = smin(coreD, (0.02 - underR3Mask * 0.24), 0.052);

  // ── 4-STAGE THERMAL INK PALETTE (exact pin-sampled values) ──
  let cCoolHalo = vec3f(0.518, 0.537, 0.592); // #848997 dusty steel-blue airbrush halo
  let cSlate    = vec3f(0.173, 0.176, 0.227); // #2C2D3A smoked slate-indigo transition
  let cObsidian = vec3f(0.043, 0.047, 0.059); // #0B0C0F void obsidian pool
  let cApricot  = vec3f(0.929, 0.482, 0.310); // #ED7B4F outer burnt apricot spray lip
  let cVermil   = vec3f(0.925, 0.373, 0.200); // #EC5F33 molten vermilion meniscus
  let cScarlet  = vec3f(0.890, 0.204, 0.106); // #E3341B searing scarlet ridge
  let cCrimson  = vec3f(0.800, 0.071, 0.224); // #CC1239 deep rose-crimson under-bleed
  let cHotPink  = vec3f(0.961, 0.047, 0.325); // #F50C53 peak thermal magenta

  var col = paper;

  // Stage 1: Velvety dusty steel-blue airbrush mist hugging LEFT edge of Ribbon 1
  let leftShift = p + vec2f(0.058, -0.006);
  let haloR1 = sdQuadBezier(leftShift, r1A, r1B, r1C);
  let haloDist = haloR1.x - (w1 * 1.48 + 0.032) + airGrain * 1.2;
  let haloMask = (1.0 - smoothstep(-0.025, 0.125, haloDist))
               * smoothstep(0.02, 0.35, haloR1.y)
               * stemTopMask * leftGuard;
  let mistTotal = clamp(haloMask * 0.94 + pig.b * 0.52, 0.0, 1.0);
  col = mix(col, cCoolHalo, mistTotal * (0.76 + 0.12 * grainFine));

  // Soft smoked slate transition inside cool halo (smooth airbrush blend, no coarse static!)
  let slateMask = (1.0 - smoothstep(-0.018, 0.068, d1 + 0.006 + airGrain))
                * smoothstep(0.03, 0.30, b1.y)
                * stemTopMask * leftGuard;
  col = mix(col, cSlate, slateMask * 0.82);

  // Stage 3A: Outer glowing apricot -> vermilion -> scarlet meniscus sweeping UP-RIGHT along Ribbon 3 & wave crest!
  let waveDist = p.y - (upperCurve - 0.034) + edgeNoise * 0.65;
  let outerFireD = min(
    d3 - 0.026 + (1.0 - smoothstep(0.02, 0.25, b3.y)) * 0.03,
    waveDist + (1.0 - smoothstep(waveStart, waveStart + 0.10, p.x)) * 0.12
  );
  let fireZone = smoothstep(waveStart - 0.03, waveStart + 0.09, p.x + (p.y - ay) * 0.18) * topMask;
  let fireFeather = (1.0 - smoothstep(-0.025, 0.088, outerFireD + airGrain * 1.5)) * fireZone;
  let fireCore = (1.0 - smoothstep(-0.018, 0.032, outerFireD + 0.010 + airGrain)) * fireZone;

  col = mix(col, cApricot, fireFeather * 0.86);
  col = mix(col, cVermil, clamp(fireCore * 1.05 + fireFeather * 0.32, 0.0, 1.0));
  let scarletLine = exp(-pow((outerFireD + 0.004) / 0.026, 2.0)) * fireZone;
  col = mix(col, cScarlet, clamp(scarletLine * 0.92, 0.0, 1.0));

  // Inner molten glow seams between the 3 ribbons (pouring smoothly down from suwupnil)
  let seam1 = exp(-pow((b1.x - w1 * 0.72) / 0.021, 2.0))
            * smoothstep(ax - hw * 0.16, ax + hw * 0.06, p.x)
            * smoothstep(0.0, 0.16, b1.y) * (1.0 - smoothstep(0.82, 1.05, b1.y))
            * step(0.0, p.x - (r1A.x + b1.y * 0.14))
            * stemTopMask;
  let seam2 = exp(-pow((b2.x - w2 * 0.68) / 0.026, 2.0))
            * smoothstep(0.02, 0.22, b2.y) * stemTopMask;
  let seam3 = exp(-pow((b3.x - w3 * 0.52) / 0.028, 2.0))
            * smoothstep(0.02, 0.20, b3.y) * topMask;

  // Stage 2: Deep Void Obsidian Core (smooth silky feather, zero blocky noise!)
  let inkCore = (1.0 - smoothstep(-0.012, 0.032, baseInkD + airGrain * 0.85)) * topMask * leftGuard;
  let obsTotal = clamp(max(inkCore, smoothstep(0.14, 0.62, pig.r) * 0.92), 0.0, 1.0);
  let deepObs = mix(cSlate, cObsidian, smoothstep(0.16, 0.68, obsTotal) * (0.68 + 0.32 * smoothstep(0.55, 0.95, p.y)));
  col = mix(col, deepObs, obsTotal);

  // Subtle sculptural 3D glossy oil folds inside the obsidian pool
  let groove1 = (1.0 - smoothstep(0.0, 0.034, abs(b1.x - w1 * 0.18))) * smoothstep(0.05, 0.3, b1.y) * stemTopMask;
  let groove2 = (1.0 - smoothstep(0.0, 0.040, abs(b2.x - w2 * 0.12))) * smoothstep(0.05, 0.35, b2.y) * stemTopMask;
  col = mix(col, cObsidian * 0.80, max(groove1, groove2) * obsTotal * 0.72);

  // Glowing vermilion/scarlet ridge seams curling between the 3 ribbons
  let innerFlame = clamp(seam1 * 0.95 + seam2 * 0.88 + seam3 * 0.96, 0.0, 1.0);
  let flameCol = mix(cScarlet, cVermil, smoothstep(0.25, 0.82, innerFlame));
  col = mix(col, flameCol, innerFlame * 0.86 * topMask);

  // Stage 4: Searing rose-crimson magenta under-bleed sweeping diagonally into bottom-right pool!
  let crimA = vec2f(ax - hw * 0.01, ay + mix(0.14, 0.11, isMob));
  let crimB = vec2f(ax + hw * 0.12, ay + mix(0.30, 0.24, isMob));
  let crimC = vec2f(mix(0.84, 0.86, isMob), 1.04);
  let cb = sdQuadBezier(p, crimA, crimB, crimC);
  let crimBand = exp(-pow(cb.x / mix(0.055, 0.045, isMob), 2.0))
               * smoothstep(0.08, 0.42, cb.y)
               * topMask;
  let crimCurl = fbm(p * vec2f(u.aspect, 1.0) * 8.0 + vec2f(-tAnim * 0.06, tAnim * 0.08));
  let crimMask = clamp(crimBand * (0.68 + 0.48 * crimCurl) * obsTotal * 1.25, 0.0, 1.0);
  let crimTone = mix(cCrimson, cHotPink, smoothstep(0.45, 0.92, crimMask) * 0.55);
  col = mix(col, crimTone, crimMask * 0.90);

  let crim2 = exp(-pow((b1.x - w1 * 0.58) / 0.032, 2.0))
            * smoothstep(0.28, 0.65, b1.y) * obsTotal * stemTopMask;
  col = mix(col, cCrimson, crim2 * 0.60);

  // Dragged thermal heat trails from interactive cursor smudging (Pass B)
  let trailHeat = smoothstep(0.08, 0.72, pig.g) + shockHeat;
  let trailCol = mix(cCrimson, mix(cVermil, cApricot, smoothstep(0.35, 0.85, trailHeat)), 0.55 + 0.3 * grainCoarse);
  col = mix(col, trailCol, clamp(trailHeat * (0.58 + u.jadu * 0.22), 0.0, 0.85));

  // Wet gloss sheen along ribbon ridges
  let glossRidge = exp(-pow((b2.x + w2 * 0.18) / 0.009, 2.0)) * smoothstep(0.06, 0.45, b2.y) * obsTotal
                 + exp(-pow((b3.x + w3 * 0.10) / 0.011, 2.0)) * smoothstep(0.02, 0.38, b3.y) * obsTotal;
  col = col + vec3f(0.95, 0.48, 0.32) * glossRidge * 0.16;

  // Delicate circular pale paper lint & soft bokeh dust specks trapped inside the dark obsidian pool (ZERO squares!)
  let lintFine = speckLayer(uv, vec2f(84.0, 54.0), 13.7, 0.885, 0.022, 0.052);
  let lintMed  = speckLayer(uv, vec2f(42.0, 28.0), 71.9, 0.925, 0.038, 0.095);
  col = mix(col, vec3f(0.84, 0.82, 0.80), lintFine * obsTotal * 0.42);
  col = mix(col, vec3f(0.74, 0.71, 0.72), lintMed * obsTotal * 0.28);

  // Subtle right-edge chromatic silkscreen heat pulse on fast swipes/jadu
  let swipeGlow = clamp(u.speed * 0.08 + u.flare * 0.25 + u.jadu * 0.18, 0.0, 0.42);
  col = mix(col, cVermil, clamp(scarletLine * swipeGlow * 0.45, 0.0, 0.28));

  return col;
}

@fragment
fn fs_main(in : VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let tAnim = u.time * (1.0 - u.reduced);

  // Velocity-driven subtle global silkscreen chromatic split (whisper-thin at rest)
  let rawVel = decodeVel(textureSampleLevel(velTex, samp, uv, 0.0).xy);
  let caAmt = 0.0005 + clamp(u.speed * 0.0014 + length(rawVel) * 0.0022 + u.flare * 0.0028, 0.0, 0.0055);
  let caDir = normalize(rawVel + u.pointerVel * 0.25 + vec2f(1.0, 0.08));

  // Sample scene (R slightly right-warm shifted like silkscreen, B slightly left)
  var col : vec3f;
  let baseC = sampleScene(uv);
  if (caAmt > 0.0012 || u.clickStr > 0.05) {
    let rC = sampleScene(clamp(uv + caDir * caAmt, vec2f(0.0), vec2f(1.0))).r;
    let bC = sampleScene(clamp(uv - caDir * caAmt, vec2f(0.0), vec2f(1.0))).b;
    col = vec3f(mix(baseC.r, rC, 0.65), baseC.g, mix(baseC.b, bC, 0.65));
  } else {
    col = baseC;
  }

  // ── FLOATING MOLTEN LIQUID-GLASS DROPLET LENS (crystal-clear refractive jewel!) ──
  let lCenter = u.lensPos;
  let lVel = u.lensVel;
  let lSpeed = length(lVel);
  let lDir = normalize(lVel + vec2f(0.0001, 0.0));
  let perp = vec2f(-lDir.y, lDir.x);

  var dp = (uv - lCenter) * vec2f(u.aspect, 1.0);
  let stretch = 1.0 + clamp(lSpeed * 0.14, 0.0, 0.28);
  let proj = dot(dp, lDir) / stretch;
  let side = dot(dp, perp) * mix(1.0, 0.92, clamp(lSpeed * 0.12, 0.0, 0.25));
  let dpS = lDir * proj + perp * side;

  let dropR = mix(0.052, 0.043, u.isMobile) * (1.0 + sin(tAnim * 1.4) * 0.02 + u.pointerDown * 0.12 + u.flare * 0.08);
  let ang = atan2(dpS.y, dpS.x);
  let rMod = dropR * (1.0 + 0.024 * sin(ang * 2.0 + tAnim * 1.1) + 0.015 * cos(ang * 3.0 - tAnim * 0.8));
  let d = length(dpS);

  // Soft translucent drop shadow underneath the clear glass bubble
  let shadowOff = (uv - (lCenter + vec2f(0.007, 0.012))) * vec2f(u.aspect, 1.0);
  let shD = length(shadowOff);
  let dropShadow = (1.0 - smoothstep(rMod * 0.55, rMod * 1.32, shD)) * 0.22;
  col = col * (1.0 - dropShadow);

  // Crystal-clear glass lens: transparent refracted interior + crisp Fresnel rim & RGB dispersion
  let inside = 1.0 - smoothstep(rMod * 0.94, rMod * 1.02, d);
  if (inside > 0.004) {
    let nd = clamp(d / max(rMod, 0.001), 0.0, 1.0);
    let nz = sqrt(max(1.0 - nd * nd, 0.0));
    let nrm = normalize(vec3f(dpS / max(rMod, 0.001), nz + 0.001));
    let unitD = dpS / max(d, 0.0005);

    // Snell convex lens refraction (curves background ink & vermilion across the glass!)
    let refrAmt = pow(nd, 1.8) * 0.072 * (1.0 + u.pointerDown * 0.35);
    let refrVec = -unitD * vec2f(1.0 / u.aspect, 1.0) * refrAmt;
    let rimDisp = smoothstep(0.62, 0.98, nd) * 0.0095 * (1.0 + clamp(lSpeed * 0.4, 0.0, 1.2) + u.flare * 0.5);
    let dispVec = unitD * vec2f(1.0 / u.aspect, 1.0) * rimDisp;

    let uvR = clamp(uv + refrVec + dispVec, vec2f(0.0), vec2f(1.0));
    let uvG = clamp(uv + refrVec, vec2f(0.0), vec2f(1.0));
    let uvB = clamp(uv + refrVec - dispVec, vec2f(0.0), vec2f(1.0));

    var lensCol = vec3f(
      sampleScene(uvR).r,
      sampleScene(uvG).g,
      sampleScene(uvB).b
    );

    // Keep interior crystal-clear & transparent (slight depth shading, NO milky white/orange haze!)
    lensCol = lensCol * mix(0.92, 1.06, smoothstep(0.35, 0.90, nd));

    // Rim-only Fresnel sheen & specular arcs matching reference.png glass droplet
    let rimBand = smoothstep(0.72, 0.98, nd);
    let fresnel = pow(1.0 - nrm.z, 3.6) * rimBand;
    let rimWarm = pow(clamp(dot(nrm, normalize(vec3f(0.78, -0.42, 0.46))), 0.0, 1.0), 5.0) * rimBand;
    let rimCool = pow(clamp(dot(nrm, normalize(vec3f(-0.76, 0.58, 0.30))), 0.0, 1.0), 4.2) * rimBand;
    let specArc = pow(clamp(dot(nrm, normalize(vec3f(-0.56, -0.70, 0.44))), 0.0, 1.0), 34.0);
    let specPin = pow(clamp(dot(nrm, normalize(vec3f(-0.42, -0.58, 0.70))), 0.0, 1.0), 96.0);

    lensCol = lensCol + vec3f(0.98, 0.52, 0.34) * rimWarm * 0.42;
    lensCol = lensCol + vec3f(0.86, 0.92, 0.98) * rimCool * 0.44;
    lensCol = lensCol + vec3f(1.0, 0.98, 0.96) * (specArc * 0.58 + specPin * 0.85);
    lensCol = mix(lensCol, vec3f(0.96, 0.95, 0.94), fresnel * 0.32);

    // Crisp glass meniscus rim ring & subtle dark outer edge hairline
    let rimRing = exp(-pow((nd - 0.965) / 0.032, 2.0));
    lensCol = mix(lensCol, vec3f(0.98, 0.96, 0.94), rimRing * 0.45);
    let darkRim = smoothstep(0.86, 0.99, nd) * clamp(dot(unitD, vec2f(0.55, 0.83)), 0.0, 1.0);
    lensCol = lensCol * (1.0 - darkRim * 0.32);

    col = mix(col, lensCol, inside * 0.98);
  }

  // Click shockwave crisp hairline ring (subtle paper-ripple flash)
  if (u.clickStr > 0.005) {
    let cd = (uv - u.clickPos) * vec2f(u.aspect, 1.0);
    let cr = length(cd);
    let sr = u.clickAge * 0.72;
    let ring = exp(-pow((cr - sr) / 0.012, 2.0)) * u.clickStr;
    col = mix(col, vec3f(0.95, 0.34, 0.17), ring * 0.42);
  }

  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

// ═══════════════════════════════════════════════════════════════════════════
// WebGL2 GLSL ES 3.00 Full-Parity Shaders
// ═══════════════════════════════════════════════════════════════════════════

export const SMUDGE_GLSL_VERT = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 verts[3] = vec2[3](
    vec2(-1.0, -1.0),
    vec2( 3.0, -1.0),
    vec2(-1.0,  3.0)
  );
  vec2 p = verts[gl_VertexID];
  gl_Position = vec4(p, 0.0, 1.0);
  vUv = vec2((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5);
}
`;

export const SMUDGE_GLSL_VELOCITY = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_prevVel;
uniform vec2 u_invRes;
uniform vec2 u_pointer;
uniform vec2 u_pointerVel;
uniform vec2 u_clickPos;
uniform float u_time;
uniform float u_dt;
uniform float u_pointerDown;
uniform float u_pointerAct;
uniform float u_clickAge;
uniform float u_clickStr;
uniform float u_jadu;
uniform float u_aspect;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), s.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), s.x),
    s.y
  );
}

vec2 curlFlow(vec2 p, float t) {
  float e = 0.06;
  float n1 = vnoise(p + vec2(0.0, e) + vec2(t * 0.08, -t * 0.06));
  float n2 = vnoise(p - vec2(0.0, e) + vec2(t * 0.08, -t * 0.06));
  float n3 = vnoise(p + vec2(e, 0.0) + vec2(-t * 0.05, t * 0.09));
  float n4 = vnoise(p - vec2(e, 0.0) + vec2(-t * 0.05, t * 0.09));
  return vec2((n1 - n2) / (2.0 * e), -(n3 - n4) / (2.0 * e));
}

vec2 encodeVel(vec2 v) { return clamp(v * 0.35 + (128.0 / 255.0), vec2(0.0), vec2(1.0)); }
vec2 decodeVel(vec2 c) {
  vec2 d = (c - (128.0 / 255.0)) / 0.35;
  return length(d) < 0.018 ? vec2(0.0) : d;
}

void main() {
  // Note: GL texture v=0 is bottom, our vUv=0 is top -> flip Y for texture lookup
  vec2 suv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 vel = decodeVel(texture(u_prevVel, suv).xy);

  vec2 ox = vec2(u_invRes.x * 1.4, 0.0);
  vec2 oy = vec2(0.0, u_invRes.y * 1.4);
  vec2 vL = decodeVel(texture(u_prevVel, suv - ox).xy);
  vec2 vR = decodeVel(texture(u_prevVel, suv + ox).xy);
  vec2 vU = decodeVel(texture(u_prevVel, suv + oy).xy);
  vec2 vD = decodeVel(texture(u_prevVel, suv - oy).xy);
  vel = mix(vel, (vL + vR + vU + vD) * 0.25, 0.14);

  vel *= mix(0.915, 0.945, u_pointerDown);

  vec2 diff = (vUv - u_pointer) * vec2(u_aspect, 1.0);
  float d2 = dot(diff, diff);
  float brushR = mix(0.088, 0.135, u_pointerDown);
  float splat = exp(-d2 / (brushR * brushR));
  float gain = mix(0.55, 1.45, u_pointerDown) * u_pointerAct;
  vec2 pVel = clamp(u_pointerVel, vec2(-2.8), vec2(2.8));
  vel += pVel * splat * gain * (u_dt * 18.0);

  vec2 c = curlFlow(vUv * 3.6, u_time) * 0.012;
  float inkMask = smoothstep(0.32, 0.85, vUv.x) * smoothstep(0.35, 0.88, vUv.y);
  vel += c * inkMask * (1.0 + u_jadu * 0.6);

  if (u_clickStr > 0.005) {
    vec2 cd = (vUv - u_clickPos) * vec2(u_aspect, 1.0);
    float r = max(length(cd), 0.0005);
    float shockR = u_clickAge * 0.72;
    float ring = exp(-abs(r - shockR) * 26.0) * sin((r - shockR) * 42.0 + 1.2);
    vel += (cd / r) * ring * u_clickStr * 1.15;
  }

  vel = clamp(vel, vec2(-1.42), vec2(1.42));
  float energy = clamp(length(vel) * 0.85 + splat * u_pointerAct * 0.25, 0.0, 1.0);
  fragColor = vec4(encodeVel(vel), energy, 1.0);
}
`;

export const SMUDGE_GLSL_PIGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_velTex;
uniform sampler2D u_prevPig;
uniform vec2 u_pointer;
uniform vec2 u_clickPos;
uniform vec2 u_anchor;
uniform float u_time;
uniform float u_dt;
uniform float u_pointerDown;
uniform float u_pointerAct;
uniform float u_clickAge;
uniform float u_clickStr;
uniform float u_aspect;
uniform float u_speed;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), s.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), s.x),
    s.y
  );
}

vec2 curlFlow(vec2 p, float t) {
  float e = 0.06;
  float n1 = vnoise(p + vec2(0.0, e) + vec2(t * 0.08, -t * 0.06));
  float n2 = vnoise(p - vec2(0.0, e) + vec2(t * 0.08, -t * 0.06));
  float n3 = vnoise(p + vec2(e, 0.0) + vec2(-t * 0.05, t * 0.09));
  float n4 = vnoise(p - vec2(e, 0.0) + vec2(-t * 0.05, t * 0.09));
  return vec2((n1 - n2) / (2.0 * e), -(n3 - n4) / (2.0 * e));
}

vec2 decodeVel(vec2 c) { return (c - 0.5) / 0.35; }

void main() {
  vec2 suv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 vel = decodeVel(texture(u_velTex, suv).xy);

  vec2 drift = curlFlow(vUv * 4.4, u_time * 0.75) * 0.0006;
  vec2 advUV = clamp(vUv - vel * u_dt * 0.175 + drift, vec2(0.001), vec2(0.999));
  vec4 prev = texture(u_prevPig, vec2(advUV.x, 1.0 - advUV.y));

  float heal = mix(0.986, 0.993, u_pointerDown);
  float obs = prev.r * heal;
  float heat = prev.g * mix(0.978, 0.988, u_pointerDown);
  float mist = prev.b * 0.984;
  float wet = prev.a * 0.972;

  vec2 pd = (vUv - u_pointer) * vec2(u_aspect, 1.0);
  float bRad = mix(0.052, 0.088, u_pointerDown);
  float brush = exp(-dot(pd, pd) / (bRad * bRad));
  float speedFactor = smoothstep(0.03, 0.85, u_speed);

  float nearInk = smoothstep(u_anchor.x - 0.18, u_anchor.x + 0.16, u_pointer.x)
                * smoothstep(u_anchor.y - 0.12, u_anchor.y + 0.25, u_pointer.y);
  float dragPull = u_pointerDown * 0.9 + nearInk * speedFactor * 0.85;

  float n = vnoise(vUv * 38.0 + vec2(u_time * 1.3, -u_time * 0.9));
  float brushTex = brush * (0.65 + 0.55 * n);

  obs += brushTex * dragPull * nearInk * 0.24;
  heat += brushTex * (speedFactor * 0.22 + u_pointerDown * 0.26) * (0.35 + nearInk * 0.65);
  mist += brushTex * speedFactor * 0.16 * (1.0 - nearInk * 0.35);
  wet += brush * (u_pointerAct * (speedFactor * 0.55 + u_pointerDown * 0.85));

  vec2 cd = (vUv - u_clickPos) * vec2(u_aspect, 1.0);
  float r = length(cd);
  float shockR = u_clickAge * 0.72;
  float splash = exp(-abs(r - shockR) * 32.0) * u_clickStr;
  heat += splash * 0.34;
  mist += splash * 0.14;
  wet += splash * 0.5;

  fragColor = vec4(clamp(obs, 0.0, 1.0), clamp(heat, 0.0, 1.0), clamp(mist, 0.0, 1.0), clamp(wet, 0.0, 1.0));
}
`;

export const SMUDGE_GLSL_COMP = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_velTex;
uniform sampler2D u_pigTex;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform vec2 u_pointerVel;
uniform vec2 u_lensPos;
uniform vec2 u_lensVel;
uniform vec2 u_clickPos;
uniform vec2 u_anchor;
uniform vec2 u_handleSize;
uniform float u_time;
uniform float u_aspect;
uniform float u_pointerAct;
uniform float u_pointerDown;
uniform float u_speed;
uniform float u_clickAge;
uniform float u_clickStr;
uniform float u_flare;
uniform float u_jadu;
uniform float u_isMobile;
uniform float u_reduced;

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
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), s.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), s.x),
    s.y
  );
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return sum;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec2 decodeVel(vec2 c) { return (c - 0.5) / 0.35; }

vec2 sdQuadBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A;
  vec2 b = A - 2.0 * B + C;
  vec2 c = a * 2.0;
  vec2 d = A - pos;
  float bb = max(dot(b, b), 1e-6);
  float kk = 1.0 / bb;
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float p = ky - kx * kx;
  float p3 = p * p * p;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p3;
  float res = 0.0;
  float tOut = 0.0;
  if (h >= 0.0) {
    float sh = sqrt(h);
    vec2 x = (vec2(sh, -sh) - q) * 0.5;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    vec2 qv = d + (c + b * t) * t;
    res = dot(qv, qv);
    tOut = t;
  } else {
    float z = sqrt(max(-p, 1e-6));
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v);
    float n = sin(v) * 1.732050808;
    vec3 t3 = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    vec2 qx = d + (c + b * t3.x) * t3.x;
    float dx = dot(qx, qx);
    vec2 qy = d + (c + b * t3.y) * t3.y;
    float dy = dot(qy, qy);
    if (dx < dy) { res = dx; tOut = t3.x; } else { res = dy; tOut = t3.y; }
  }
  return vec2(sqrt(max(res, 0.0)), tOut);
}

float fiberLayer(vec2 uv, float scale, float seedOffset, float thresh) {
  vec2 p = uv * vec2(u_aspect, 1.0) * scale;
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 rnd = hash22(cell + seedOffset);
  float presence = step(thresh, rnd.x);
  float ang = rnd.y * 6.2831853;
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 rp = mat2(ca, -sa, sa, ca) * (f - (rnd - 0.5) * 0.22);
  float len = 0.085 + 0.11 * hash21(cell + seedOffset + 7.3);
  float curve = (hash21(cell + seedOffset + 19.1) - 0.5) * 0.14;
  float x = clamp(rp.x, -len, len);
  float yCurve = curve * (x * x) / max(len * len, 0.01);
  float d = length(vec2(rp.x - x, rp.y - yCurve));
  float thick = 0.0042 + 0.0028 * rnd.y;
  return presence * (1.0 - smoothstep(thick, thick + 0.0085, d));
}

float speckLayer(vec2 uv, vec2 gridScale, float seedOffset, float thresh, float minR, float maxR) {
  vec2 gp = uv * gridScale;
  vec2 cell = floor(gp);
  vec2 f = fract(gp) - 0.5;
  vec2 rnd = hash22(cell + seedOffset);
  float on = step(thresh, rnd.x);
  vec2 off = (hash22(cell + seedOffset + 23.7) - 0.5) * 0.52;
  vec2 dv = (f - off) * vec2(u_aspect * (gridScale.y / max(gridScale.x, 1.0)), 1.0);
  float r = mix(minR, maxR, rnd.y);
  float d = length(dv);
  return on * (1.0 - smoothstep(r * 0.45, r, d)) * (0.45 + 0.55 * hash21(cell + seedOffset + 5.1));
}

vec3 renderPaper(vec2 uv) {
  vec3 baseLight = vec3(0.892, 0.888, 0.874);
  vec3 baseWarm  = vec3(0.854, 0.850, 0.836);
  vec2 pA = uv * vec2(u_aspect, 1.0);
  float coarse = fbm(pA * 3.1 + vec2(1.2, 4.7));
  float fine = vnoise(pA * 76.0);
  float micro = vnoise(pA * 240.0);

  vec3 col = mix(baseWarm, baseLight, smoothstep(0.22, 0.78, coarse));
  col += (fine - 0.5) * 0.022;
  col += (micro - 0.5) * 0.016;

  float c1x = uv.x - 0.43 + sin(uv.y * 5.2 + 0.4) * 0.018 + (fbm(uv * vec2(4.0, 9.0)) - 0.5) * 0.028;
  float crease1 = exp(-c1x * c1x / 0.00018);
  float crease1Hi = exp(-(c1x - 0.012) * (c1x - 0.012) / 0.00012);
  float c2 = (uv.x * 0.62 + uv.y * 0.78) - 0.86 + (fbm(pA * 4.5 + 9.2) - 0.5) * 0.035;
  float crease2 = exp(-c2 * c2 / 0.00032) * smoothstep(0.18, 0.85, uv.x);
  float c3 = uv.y - 0.29 + (uv.x - 0.6) * 0.08 + (fbm(pA * 3.8 + 2.1) - 0.5) * 0.022;
  float crease3 = exp(-c3 * c3 / 0.00014) * smoothstep(0.55, 0.92, uv.x);

  col -= vec3(0.042, 0.042, 0.039) * crease1;
  col += vec3(0.022, 0.021, 0.019) * crease1Hi;
  col -= vec3(0.028, 0.028, 0.026) * crease2;
  col -= vec3(0.024, 0.024, 0.022) * crease3;

  float f1 = fiberLayer(uv, 14.0, 3.1, 0.955);
  float f2 = fiberLayer(uv, 22.0, 14.7, 0.972);
  float fiber = max(f1, f2 * 0.75);
  col = mix(col, vec3(0.24, 0.235, 0.25), fiber * 0.24);

  float pit = speckLayer(uv, vec2(58.0, 38.0), 33.4, 0.925, 0.028, 0.055);
  col -= vec3(0.075, 0.072, 0.070) * pit;
  float paleFleck = speckLayer(uv, vec2(42.0, 28.0), 91.2, 0.94, 0.035, 0.07);
  col += vec3(0.045, 0.044, 0.040) * paleFleck;

  float edge = length((uv - vec2(0.5)) * vec2(1.08, 1.04));
  col *= (1.0 - smoothstep(0.45, 0.92, edge) * 0.08);

  float ruleMask = exp(-abs(uv.y * u_resolution.y - 64.0) * 1.45);
  col = mix(col, col - vec3(0.05), ruleMask * 0.42);
  return col;
}

vec3 sampleScene(vec2 uv) {
  vec2 suv = vec2(uv.x, 1.0 - uv.y);
  vec2 rawVel = decodeVel(texture(u_velTex, suv).xy);
  vec4 pig = texture(u_pigTex, suv);

  vec3 paper = renderPaper(uv);
  float tAnim = u_time * (1.0 - u_reduced);
  float breathe = sin(tAnim * 0.85 + uv.y * 3.2) * 0.0042 * (1.0 + u_jadu * 0.7);
  float breathe2 = cos(tAnim * 0.65 + uv.x * 2.8) * 0.0034;
  vec2 flowWarp = rawVel * 0.054 * (1.0 + u_pointerDown * 0.5);

  vec2 shockDisp = vec2(0.0);
  float shockHeat = 0.0;
  if (u_clickStr > 0.004) {
    vec2 cd = (uv - u_clickPos) * vec2(u_aspect, 1.0);
    float r = max(length(cd), 0.0005);
    float shockR = u_clickAge * 0.72;
    float ring = exp(-abs(r - shockR) * 28.0);
    shockDisp = (cd / r) * ring * sin((r - shockR) * 38.0) * u_clickStr * 0.022;
    shockHeat = ring * u_clickStr * (0.55 + u_flare * 0.6);
  }

  vec2 wuv = uv - flowWarp + shockDisp + vec2(breathe, breathe2);
  float hw = max(u_handleSize.x, 0.22);
  float ax = u_anchor.x;
  float ay = u_anchor.y;
  float isMob = u_isMobile;

  float grainFine = vnoise(wuv * vec2(u_aspect, 1.0) * 190.0);
  float grainCoarse = vnoise(wuv * vec2(u_aspect, 1.0) * 44.0);
  float airGrain = (grainFine - 0.5) * 0.008 + (grainCoarse - 0.5) * 0.010;

  vec2 p = wuv;
  vec2 r1A = vec2(ax - hw * mix(0.11, 0.13, isMob), ay - 0.018);
  vec2 r1B = vec2(ax - hw * mix(0.08, 0.09, isMob), ay + mix(0.24, 0.19, isMob));
  vec2 r1C = vec2(mix(0.76, 0.68, isMob), 1.08);
  vec2 b1 = sdQuadBezier(p, r1A, r1B, r1C);

  vec2 r2A = vec2(ax + hw * mix(0.04, 0.03, isMob), ay - 0.020);
  vec2 r2B = vec2(ax + hw * mix(0.09, 0.11, isMob), ay + mix(0.21, 0.16, isMob));
  vec2 r2C = vec2(mix(0.96, 0.94, isMob), 1.07);
  vec2 b2 = sdQuadBezier(p, r2A, r2B, r2C);

  vec2 r3A = vec2(ax + hw * mix(0.18, 0.19, isMob), ay - 0.022);
  vec2 r3B = vec2(ax + hw * mix(0.25, 0.28, isMob), ay + mix(0.22, 0.16, isMob));
  vec2 r3C = vec2(1.06, mix(0.41, 0.56, isMob));
  vec2 b3 = sdQuadBezier(p, r3A, r3B, r3C);

  float waveStart = r3A.x - 0.02;
  float waveSpan = max(1.02 - waveStart, 0.15);
  float xt = clamp((p.x - waveStart) / waveSpan, 0.0, 1.0);
  float bellyDrop = sin(xt * 3.14159) * mix(0.09, 0.055, isMob);
  float upperCurve = mix(ay + 0.015, mix(0.43, 0.57, isMob), pow(xt, 1.35)) + bellyDrop;

  vec2 poolEdge = mix(vec2(0.89, 0.89), vec2(0.82, 0.91), isMob);
  float poolDist = length((p - poolEdge) * vec2(0.76, 1.0)) - mix(0.35, 0.34, isMob);

  float w1 = mix(0.010, mix(0.105, 0.088, isMob), pow(b1.y, 0.82));
  float w2 = mix(0.012, mix(0.135, 0.115, isMob), pow(b2.y, 0.78));
  float w3 = mix(0.014, mix(0.068, 0.055, isMob), pow(b3.y, 0.72));

  float d1 = b1.x - w1;
  float d2 = b2.x - w2;
  float d3 = b3.x - w3;

  float rightRise = smoothstep(r3A.x - 0.02, r3A.x + 0.16, p.x);
  float stemTopMask = smoothstep(ay - 0.045, ay + 0.006, p.y);
  float topMask = max(stemTopMask, rightRise);

  float leftGuard = smoothstep(mix(0.34, 0.08, isMob), mix(0.50, 0.28, isMob), wuv.x + (1.0 - wuv.y) * 0.18);
  float edgeNoise = (fbm(p * vec2(u_aspect, 1.0) * 6.0 + vec2(tAnim * 0.05, -tAnim * 0.04)) - 0.5) * 0.022;
  float coreD = smin(smin(d1, d2, 0.032), smin(d3, poolDist, 0.058), 0.045) + edgeNoise * 0.5;
  float underR3Mask = smoothstep(upperCurve - 0.012 + edgeNoise, upperCurve + 0.075, p.y)
                    * smoothstep(waveStart, waveStart + 0.12, p.x);
  float baseInkD = smin(coreD, (0.02 - underR3Mask * 0.24), 0.052);

  vec3 cCoolHalo = vec3(0.518, 0.537, 0.592);
  vec3 cSlate    = vec3(0.173, 0.176, 0.227);
  vec3 cObsidian = vec3(0.043, 0.047, 0.059);
  vec3 cApricot  = vec3(0.929, 0.482, 0.310);
  vec3 cVermil   = vec3(0.925, 0.373, 0.200);
  vec3 cScarlet  = vec3(0.890, 0.204, 0.106);
  vec3 cCrimson  = vec3(0.800, 0.071, 0.224);
  vec3 cHotPink  = vec3(0.961, 0.047, 0.325);

  vec3 col = paper;

  vec2 haloR1 = sdQuadBezier(p + vec2(0.058, -0.006), r1A, r1B, r1C);
  float haloDist = haloR1.x - (w1 * 1.48 + 0.032) + airGrain * 1.2;
  float haloMask = (1.0 - smoothstep(-0.025, 0.125, haloDist)) * smoothstep(0.02, 0.35, haloR1.y) * stemTopMask * leftGuard;
  col = mix(col, cCoolHalo, clamp(haloMask * 0.94 + pig.b * 0.52, 0.0, 1.0) * (0.76 + 0.12 * grainFine));

  float slateMask = (1.0 - smoothstep(-0.018, 0.068, d1 + 0.006 + airGrain)) * smoothstep(0.03, 0.30, b1.y) * stemTopMask * leftGuard;
  col = mix(col, cSlate, slateMask * 0.82);

  float waveDist = p.y - (upperCurve - 0.034) + edgeNoise * 0.65;
  float outerFireD = min(
    d3 - 0.026 + (1.0 - smoothstep(0.02, 0.25, b3.y)) * 0.03,
    waveDist + (1.0 - smoothstep(waveStart, waveStart + 0.10, p.x)) * 0.12
  );
  float fireZone = smoothstep(waveStart - 0.03, waveStart + 0.09, p.x + (p.y - ay) * 0.18) * topMask;
  float fireFeather = (1.0 - smoothstep(-0.025, 0.088, outerFireD + airGrain * 1.5)) * fireZone;
  float fireCore = (1.0 - smoothstep(-0.018, 0.032, outerFireD + 0.010 + airGrain)) * fireZone;
  col = mix(col, cApricot, fireFeather * 0.86);
  col = mix(col, cVermil, clamp(fireCore * 1.05 + fireFeather * 0.32, 0.0, 1.0));
  float scarletLine = exp(-pow((outerFireD + 0.004) / 0.026, 2.0)) * fireZone;
  col = mix(col, cScarlet, clamp(scarletLine * 0.92, 0.0, 1.0));

  float seam1 = exp(-pow((b1.x - w1 * 0.72) / 0.021, 2.0))
              * smoothstep(ax - hw * 0.16, ax + hw * 0.06, p.x)
              * smoothstep(0.0, 0.16, b1.y) * (1.0 - smoothstep(0.82, 1.05, b1.y))
              * step(0.0, p.x - (r1A.x + b1.y * 0.14)) * stemTopMask;
  float seam2 = exp(-pow((b2.x - w2 * 0.68) / 0.026, 2.0)) * smoothstep(0.02, 0.22, b2.y) * stemTopMask;
  float seam3 = exp(-pow((b3.x - w3 * 0.52) / 0.028, 2.0)) * smoothstep(0.02, 0.20, b3.y) * topMask;

  float inkCore = (1.0 - smoothstep(-0.012, 0.032, baseInkD + airGrain * 0.85)) * topMask * leftGuard;
  float obsTotal = clamp(max(inkCore, smoothstep(0.14, 0.62, pig.r) * 0.92), 0.0, 1.0);
  vec3 deepObs = mix(cSlate, cObsidian, smoothstep(0.16, 0.68, obsTotal) * (0.68 + 0.32 * smoothstep(0.55, 0.95, p.y)));
  col = mix(col, deepObs, obsTotal);

  float groove1 = (1.0 - smoothstep(0.0, 0.034, abs(b1.x - w1 * 0.18))) * smoothstep(0.05, 0.3, b1.y) * stemTopMask;
  float groove2 = (1.0 - smoothstep(0.0, 0.040, abs(b2.x - w2 * 0.12))) * smoothstep(0.05, 0.35, b2.y) * stemTopMask;
  col = mix(col, cObsidian * 0.80, max(groove1, groove2) * obsTotal * 0.72);

  float innerFlame = clamp(seam1 * 0.95 + seam2 * 0.88 + seam3 * 0.96, 0.0, 1.0);
  col = mix(col, mix(cScarlet, cVermil, smoothstep(0.25, 0.82, innerFlame)), innerFlame * 0.86 * topMask);

  vec2 crimA = vec2(ax - hw * 0.01, ay + mix(0.14, 0.11, isMob));
  vec2 crimB = vec2(ax + hw * 0.12, ay + mix(0.30, 0.24, isMob));
  vec2 crimC = vec2(mix(0.84, 0.86, isMob), 1.04);
  vec2 cb = sdQuadBezier(p, crimA, crimB, crimC);
  float crimBand = exp(-pow(cb.x / mix(0.055, 0.045, isMob), 2.0)) * smoothstep(0.08, 0.42, cb.y) * topMask;
  float crimCurl = fbm(p * vec2(u_aspect, 1.0) * 8.0 + vec2(-tAnim * 0.06, tAnim * 0.08));
  float crimMask = clamp(crimBand * (0.68 + 0.48 * crimCurl) * obsTotal * 1.25, 0.0, 1.0);
  col = mix(col, mix(cCrimson, cHotPink, smoothstep(0.45, 0.92, crimMask) * 0.55), crimMask * 0.90);

  float crim2 = exp(-pow((b1.x - w1 * 0.58) / 0.032, 2.0)) * smoothstep(0.28, 0.65, b1.y) * obsTotal * stemTopMask;
  col = mix(col, cCrimson, crim2 * 0.60);

  float trailHeat = smoothstep(0.08, 0.72, pig.g) + shockHeat;
  vec3 trailCol = mix(cCrimson, mix(cVermil, cApricot, smoothstep(0.35, 0.85, trailHeat)), 0.55 + 0.3 * grainCoarse);
  col = mix(col, trailCol, clamp(trailHeat * (0.58 + u_jadu * 0.22), 0.0, 0.85));

  float glossRidge = exp(-pow((b2.x + w2 * 0.18) / 0.009, 2.0)) * smoothstep(0.06, 0.45, b2.y) * obsTotal
                   + exp(-pow((b3.x + w3 * 0.10) / 0.011, 2.0)) * smoothstep(0.02, 0.38, b3.y) * obsTotal;
  col += vec3(0.95, 0.48, 0.32) * glossRidge * 0.16;

  float lintFine = speckLayer(uv, vec2(84.0, 54.0), 13.7, 0.885, 0.022, 0.052);
  float lintMed = speckLayer(uv, vec2(42.0, 28.0), 71.9, 0.925, 0.038, 0.095);
  col = mix(col, vec3(0.84, 0.82, 0.80), lintFine * obsTotal * 0.42);
  col = mix(col, vec3(0.74, 0.71, 0.72), lintMed * obsTotal * 0.28);

  float swipeGlow = clamp(u_speed * 0.08 + u_flare * 0.25 + u_jadu * 0.18, 0.0, 0.42);
  col = mix(col, cVermil, clamp(scarletLine * swipeGlow * 0.45, 0.0, 0.28));
  return col;
}

void main() {
  vec2 uv = vUv;
  float tAnim = u_time * (1.0 - u_reduced);
  vec2 rawVel = decodeVel(texture(u_velTex, vec2(uv.x, 1.0 - uv.y)).xy);
  float caAmt = 0.0005 + clamp(u_speed * 0.0014 + length(rawVel) * 0.0022 + u_flare * 0.0028, 0.0, 0.0055);
  vec2 caDir = normalize(rawVel + u_pointerVel * 0.25 + vec2(1.0, 0.08));

  vec3 baseC = sampleScene(uv);
  vec3 col = baseC;
  if (caAmt > 0.0012 || u_clickStr > 0.05) {
    float rC = sampleScene(clamp(uv + caDir * caAmt, vec2(0.0), vec2(1.0))).r;
    float bC = sampleScene(clamp(uv - caDir * caAmt, vec2(0.0), vec2(1.0))).b;
    col = vec3(mix(baseC.r, rC, 0.65), baseC.g, mix(baseC.b, bC, 0.65));
  }

  vec2 lCenter = u_lensPos;
  vec2 lVel = u_lensVel;
  float lSpeed = length(lVel);
  vec2 lDir = normalize(lVel + vec2(0.0001, 0.0));
  vec2 perp = vec2(-lDir.y, lDir.x);

  vec2 dp = (uv - lCenter) * vec2(u_aspect, 1.0);
  float stretch = 1.0 + clamp(lSpeed * 0.14, 0.0, 0.28);
  vec2 dpS = lDir * (dot(dp, lDir) / stretch) + perp * (dot(dp, perp) * mix(1.0, 0.92, clamp(lSpeed * 0.12, 0.0, 0.25)));

  float dropR = mix(0.052, 0.043, u_isMobile) * (1.0 + sin(tAnim * 1.4) * 0.02 + u_pointerDown * 0.12 + u_flare * 0.08);
  float ang = atan(dpS.y, dpS.x);
  float rMod = dropR * (1.0 + 0.024 * sin(ang * 2.0 + tAnim * 1.1) + 0.015 * cos(ang * 3.0 - tAnim * 0.8));
  float d = length(dpS);

  vec2 shadowOff = (uv - (lCenter + vec2(0.007, 0.012))) * vec2(u_aspect, 1.0);
  col *= (1.0 - (1.0 - smoothstep(rMod * 0.55, rMod * 1.32, length(shadowOff))) * 0.22);

  float inside = 1.0 - smoothstep(rMod * 0.94, rMod * 1.02, d);
  if (inside > 0.004) {
    float nd = clamp(d / max(rMod, 0.001), 0.0, 1.0);
    float nz = sqrt(max(1.0 - nd * nd, 0.0));
    vec3 nrm = normalize(vec3(dpS / max(rMod, 0.001), nz + 0.001));
    vec2 unitD = dpS / max(d, 0.0005);

    vec2 refrVec = -unitD * vec2(1.0 / u_aspect, 1.0) * (pow(nd, 1.8) * 0.072 * (1.0 + u_pointerDown * 0.35));
    float rimDisp = smoothstep(0.62, 0.98, nd) * 0.0095 * (1.0 + clamp(lSpeed * 0.4, 0.0, 1.2) + u_flare * 0.5);
    vec2 dispVec = unitD * vec2(1.0 / u_aspect, 1.0) * rimDisp;

    vec3 lensCol = vec3(
      sampleScene(clamp(uv + refrVec + dispVec, vec2(0.0), vec2(1.0))).r,
      sampleScene(clamp(uv + refrVec, vec2(0.0), vec2(1.0))).g,
      sampleScene(clamp(uv + refrVec - dispVec, vec2(0.0), vec2(1.0))).b
    );

    lensCol *= mix(0.92, 1.06, smoothstep(0.35, 0.90, nd));

    float rimBand = smoothstep(0.72, 0.98, nd);
    float fresnel = pow(1.0 - nrm.z, 3.6) * rimBand;
    float rimWarm = pow(clamp(dot(nrm, normalize(vec3(0.78, -0.42, 0.46))), 0.0, 1.0), 5.0) * rimBand;
    float rimCool = pow(clamp(dot(nrm, normalize(vec3(-0.76, 0.58, 0.30))), 0.0, 1.0), 4.2) * rimBand;
    float specArc = pow(clamp(dot(nrm, normalize(vec3(-0.56, -0.70, 0.44))), 0.0, 1.0), 34.0);
    float specPin = pow(clamp(dot(nrm, normalize(vec3(-0.42, -0.58, 0.70))), 0.0, 1.0), 96.0);

    lensCol += vec3(0.98, 0.52, 0.34) * rimWarm * 0.42;
    lensCol += vec3(0.86, 0.92, 0.98) * rimCool * 0.44;
    lensCol += vec3(1.0, 0.98, 0.96) * (specArc * 0.58 + specPin * 0.85);
    lensCol = mix(lensCol, vec3(0.96, 0.95, 0.94), fresnel * 0.32);
    lensCol = mix(lensCol, vec3(0.98, 0.96, 0.94), exp(-pow((nd - 0.965) / 0.032, 2.0)) * 0.45);
    lensCol *= (1.0 - smoothstep(0.86, 0.99, nd) * clamp(dot(unitD, vec2(0.55, 0.83)), 0.0, 1.0) * 0.32);

    col = mix(col, lensCol, inside * 0.98);
  }

  if (u_clickStr > 0.005) {
    vec2 cd = (uv - u_clickPos) * vec2(u_aspect, 1.0);
    float ring = exp(-pow((length(cd) - u_clickAge * 0.72) / 0.012, 2.0)) * u_clickStr;
    col = mix(col, vec3(0.95, 0.34, 0.17), ring * 0.42);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

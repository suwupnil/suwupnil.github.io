import { useEffect, useMemo, useRef } from 'react';

const SYNODIC_MONTH = 29.53058867;
// Known J2000 reference New Moon: 2000-01-06 18:14 UTC
const REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

interface LunarInfo {
  phase: number; // 0..1 (0 = new, 0.5 = full)
  illumination: number; // 0..1
  name: string;
  ageDays: number;
}

function getLunarInfo(nowMs: number): LunarInfo {
  const daysSince = (nowMs - REF_NEW_MOON_MS) / 86_400_000;
  const phase = ((daysSince / SYNODIC_MONTH) % 1 + 1) % 1;
  const illumination = 0.5 * (1 - Math.cos(phase * Math.PI * 2));
  const ageDays = phase * SYNODIC_MONTH;

  let name = 'New Moon';
  if (phase < 0.03 || phase > 0.97) name = 'New Moon';
  else if (phase < 0.22) name = 'Waxing Crescent';
  else if (phase < 0.28) name = 'First Quarter';
  else if (phase < 0.47) name = 'Waxing Gibbous';
  else if (phase < 0.53) name = 'Full Moon';
  else if (phase < 0.72) name = 'Waning Gibbous';
  else if (phase < 0.78) name = 'Last Quarter';
  else name = 'Waning Crescent';

  return { phase, illumination, name, ageDays };
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  offset: number;
  warm: boolean;
}

interface Crater {
  x: number;
  y: number;
  r: number;
  shade: number;
}

export interface MoonphaseMiniProps {
  className?: string;
}

export function MoonphaseMini({ className }: MoonphaseMiniProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const lunar = useMemo(() => getLunarInfo(Date.now()), []);

  const sceneData = useMemo(() => {
    const rng = seededRand(20261225);
    const stars: Star[] = Array.from({ length: 42 }, () => ({
      x: rng(),
      y: rng(),
      r: 0.55 + rng() * 1.15,
      speed: 0.9 + rng() * 2.2,
      offset: rng() * Math.PI * 2,
      warm: rng() > 0.72,
    }));

    const craters: Crater[] = [
      { x: -0.34, y: -0.24, r: 0.21, shade: 0.14 },
      { x: 0.26, y: -0.32, r: 0.16, shade: 0.11 },
      { x: 0.08, y: 0.16, r: 0.22, shade: 0.12 },
      { x: 0.44, y: 0.18, r: 0.11, shade: 0.1 },
      { x: -0.48, y: 0.26, r: 0.13, shade: 0.11 },
      { x: -0.04, y: -0.56, r: 0.1, shade: 0.09 },
      { x: -0.24, y: 0.48, r: 0.11, shade: 0.09 },
      { x: 0.48, y: -0.1, r: 0.08, shade: 0.08 },
    ];
    return { stars, craters };
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let inView = true;
    let hidden = document.hidden;
    let rafId = 0;

    const targetPtr = { x: 0, y: 0 };
    const currentPtr = { x: 0, y: 0 };

    // Precomputed high-res offscreen buffer for crisp astronomical lunar shading.
    const moonBuf = document.createElement('canvas');
    const moonBufSize = 256;
    moonBuf.width = moonBufSize;
    moonBuf.height = moonBufSize;
    const moonCtx = moonBuf.getContext('2d');

    if (moonCtx) {
      const hash2 = (ix: number, iy: number) => {
        const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
        return s - Math.floor(s);
      };
      const vnoise = (x: number, y: number) => {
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
      };
      const fbm = (x: number, y: number) =>
        vnoise(x, y) * 0.52 +
        vnoise(x * 2.13 + 5.7, y * 2.13 - 3.1) * 0.28 +
        vnoise(x * 4.41 - 2.3, y * 4.41 + 8.9) * 0.14 +
        vnoise(x * 9.02 + 1.1, y * 9.02 - 6.4) * 0.06;

      const img = moonCtx.createImageData(moonBufSize, moonBufSize);
      const data = img.data;
      const half = moonBufSize * 0.5;
      const rad = moonBufSize * 0.46;
      const phaseAngle = lunar.phase * Math.PI * 2;
      // Sun direction orbiting the moon: 0 = behind (new), PI = in front (full).
      const lx = Math.sin(phaseAngle);
      const ly = -0.18;
      const lz = -Math.cos(phaseAngle);
      const lLen = Math.hypot(lx, ly, lz);
      const sunX = lx / lLen;
      const sunY = ly / lLen;
      const sunZ = lz / lLen;

      for (let py = 0; py < moonBufSize; py++) {
        for (let px = 0; px < moonBufSize; px++) {
          const dx = (px + 0.5 - half) / rad;
          const dy = (py + 0.5 - half) / rad;
          const r2 = dx * dx + dy * dy;
          if (r2 > 1.0) continue;

          const dz = Math.sqrt(1 - r2);
          const idx = (py * moonBufSize + px) * 4;

          // Subtle organic maria & soft directional crater basins (no outlined bubble rings)
          const sx = dx * (1.8 + 0.6 * (1 - dz));
          const sy = dy * (1.8 + 0.6 * (1 - dz));
          const macroMaria = fbm(sx * 1.4 + 1.2, sy * 1.4 + 2.8) - 0.5;
          let albedo = 0.8 + macroMaria * 0.42 + (fbm(sx * 3.1 + 3.4, sy * 3.1 - 1.9) - 0.5) * 0.22;
          for (let c = 0; c < sceneData.craters.length; c++) {
            const cr = sceneData.craters[c];
            const cx = (dx - cr.x) / cr.r;
            const cy = (dy - cr.y) / cr.r;
            const dist = Math.hypot(cx, cy);
            if (dist < 1.15) {
              if (dist < 0.92) {
                const basin = 1 - (dist / 0.92) * (dist / 0.92);
                const dirBias = Math.max(-1, Math.min(1, cx * sunX + cy * sunY));
                albedo -= cr.shade * (0.72 - 0.35 * dirBias) * basin;
              }
              const rimRing = Math.exp(-Math.pow((dist - 0.96) * 8.0, 2));
              const sunSide = Math.max(0, (cx * sunX + cy * sunY) * 0.6 + 0.25);
              albedo += 0.032 * rimRing * sunSide;
            }
          }
          // Subtle micro-regolith grain
          const grain = (hash2(px * 1.1, py * 1.1) - 0.5) * 0.045;
          albedo = Math.max(0.46, Math.min(1.04, albedo + grain));

          const ndl = dx * sunX + dy * sunY + dz * sunZ;
          const lit = Math.max(0, Math.min(1, (ndl + 0.03) * 1.16));
          const crispLit = Math.pow(lit, 0.78);
          const limb = Math.pow(dz, 0.28);

          // Earthshine cool-blue glow (#9bb8ff) on dark side + crisp lunar white (#f0f4fc) on lit side.
          const earthshine = (1 - crispLit) * (0.14 + 0.14 * (1 - dz));
          const rimGlow = Math.pow(1 - dz, 3.0) * (0.28 + 0.42 * crispLit);

          const baseR = 240 * albedo * crispLit * limb + 155 * earthshine + 155 * rimGlow * 0.42;
          const baseG = 244 * albedo * crispLit * limb + 184 * earthshine + 184 * rimGlow * 0.54;
          const baseB = 252 * albedo * crispLit * limb + 255 * earthshine + 255 * rimGlow * 0.92;

          // Razor-sharp stippled Bayer dithering strictly along the terminator edge.
          const bx = px & 3;
          const by = py & 3;
          const q = bx ^ by;
          const bayer =
            ((((q & 1) << 3) | ((by & 1) << 2) | (q & 2) | ((by & 2) >> 1)) + 0.5) / 16 - 0.5;
          const termBand = Math.exp(-Math.pow(ndl * 8.5, 2));
          const dither = bayer * termBand * 26;

          const edgeAlpha = Math.max(0, Math.min(1, (1 - Math.sqrt(r2)) * 42));
          data[idx] = Math.max(6, Math.min(255, baseR + dither));
          data[idx + 1] = Math.max(8, Math.min(255, baseG + dither));
          data[idx + 2] = Math.max(15, Math.min(255, baseB + dither * 1.1));
          data[idx + 3] = Math.round(edgeAlpha * 255);
        }
      }
      moonCtx.putImageData(img, 0, 0);
    }

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (timeSec: number) => {
      currentPtr.x += (targetPtr.x - currentPtr.x) * (prefersReduced ? 1 : 0.08);
      currentPtr.y += (targetPtr.y - currentPtr.y) * (prefersReduced ? 1 : 0.08);

      // Moonphase exact sky gradient: #06080f -> #0c111d
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, '#06080f');
      skyGrad.addColorStop(1, '#0c111d');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft warm Milky Way diagonal haze (#f5daab)
      const mw = ctx.createRadialGradient(
        width * (0.28 + currentPtr.x * 0.04),
        height * (0.68 + currentPtr.y * 0.04),
        4,
        width * 0.45,
        height * 0.52,
        Math.max(width, height) * 0.85
      );
      mw.addColorStop(0, 'rgba(245, 218, 171, 0.13)');
      mw.addColorStop(0.45, 'rgba(155, 184, 255, 0.06)');
      mw.addColorStop(1, 'rgba(6, 8, 15, 0)');
      ctx.fillStyle = mw;
      ctx.fillRect(0, 0, width, height);

      // Twinkling starfield (#f0f4fc / #f5daab)
      for (const s of sceneData.stars) {
        const twinkle = prefersReduced
          ? 0.8
          : 0.45 + 0.55 * Math.sin(timeSec * s.speed + s.offset);
        const sx = s.x * width - currentPtr.x * 6 * (s.r * 0.6);
        const sy = s.y * height - currentPtr.y * 4 * (s.r * 0.6);
        ctx.fillStyle = s.warm
          ? `rgba(245, 218, 171, ${(0.28 + twinkle * 0.58).toFixed(3)})`
          : `rgba(240, 244, 252, ${(0.24 + twinkle * 0.66).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const cx = width * 0.5 + currentPtr.x * 9;
      const cy = height * 0.46 + currentPtr.y * 7;
      const moonR = Math.min(width, height) * 0.255;

      // Lunar corona & earthshine halo (#9bb8ff)
      const corona = ctx.createRadialGradient(cx, cy, moonR * 0.72, cx, cy, moonR * 2.1);
      corona.addColorStop(0, 'rgba(155, 184, 255, 0.30)');
      corona.addColorStop(0.45, 'rgba(155, 184, 255, 0.11)');
      corona.addColorStop(1, 'rgba(12, 17, 29, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, moonR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Stippled orbital ring echoing rmoon.me & moonphase
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.24 + currentPtr.x * 0.08);
      const orbitRx = moonR * 1.62;
      const orbitRy = moonR * 0.56;
      const dots = 56;
      for (let i = 0; i < dots; i++) {
        const a = (i / dots) * Math.PI * 2 + (prefersReduced ? 0 : timeSec * 0.09);
        const dx = Math.cos(a) * orbitRx;
        const dy = Math.sin(a) * orbitRy;
        const depth = Math.sin(a);
        const dotAlpha = 0.16 + Math.max(0, depth) * 0.55;
        ctx.fillStyle = `rgba(155, 184, 255, ${dotAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dx, dy, depth > 0.2 ? 1.15 : 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      // One traveling satellite dot along the orbit
      const satA = prefersReduced ? 0.6 : timeSec * 0.42;
      const satX = Math.cos(satA) * orbitRx;
      const satY = Math.sin(satA) * orbitRy;
      ctx.fillStyle = '#f5daab';
      ctx.beginPath();
      ctx.arc(satX, satY, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Rendered lunar sphere with exact synodic phase terminator
      const drawSize = moonR * 2.17;
      ctx.drawImage(moonBuf, cx - drawSize * 0.5, cy - drawSize * 0.5, drawSize, drawSize);

      // Subtle rim stipple dots around the lunar limb
      const rimDots = 36;
      for (let i = 0; i < rimDots; i++) {
        const a = (i / rimDots) * Math.PI * 2;
        const rx = cx + Math.cos(a) * (moonR * 1.09);
        const ry = cy + Math.sin(a) * (moonR * 1.09);
        ctx.fillStyle = 'rgba(240, 244, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(rx, ry, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      if (!inView || hidden) return;
      draw(nowMs * 0.001);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (prefersReduced) {
        draw(1.5);
        return;
      }
      if (!rafId && inView && !hidden) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      targetPtr.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetPtr.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (prefersReduced) draw(1.5);
    };

    const onPointerLeave = () => {
      targetPtr.x = 0;
      targetPtr.y = 0;
      if (prefersReduced) draw(1.5);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        start();
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now() * 0.001);
    });
    ro.observe(wrap);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) {
          start();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.05 }
    );
    io.observe(wrap);

    wrap.addEventListener('pointermove', onPointerMove);
    wrap.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    resize();
    draw(1.5);
    start();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      wrap.removeEventListener('pointermove', onPointerMove);
      wrap.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lunar.phase, sceneData]);

  const pct = Math.round(lunar.illumination * 100);

  return (
    <div
      ref={wrapRef}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '164px',
        overflow: 'hidden',
        borderRadius: '10px',
        border: '1px solid rgba(155, 184, 255, 0.22)',
        background: 'linear-gradient(180deg, #06080f 0%, #0c111d 100%)',
      }}
      role="img"
      aria-label={`Live moon phase: ${lunar.name}, ${pct}% illuminated`}
    >
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 'auto 0 0 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.45rem 0.65rem',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.62rem',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: '#f0f4fc',
          background: 'linear-gradient(180deg, rgba(6,8,15,0) 0%, rgba(6,8,15,0.72) 100%)',
          pointerEvents: 'none',
        }}
      >
        <span style={{ color: '#9bb8ff' }}>{lunar.name}</span>
        <span className="tabular" style={{ color: '#f5daab' }}>
          {pct}% · d{Math.floor(lunar.ageDays)}
        </span>
      </div>
    </div>
  );
}

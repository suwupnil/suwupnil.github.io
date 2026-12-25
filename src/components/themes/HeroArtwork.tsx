import { useEffect, useRef } from 'react';
import type { ThemeId } from '../../data/themes';
import { HorizonCanvas } from '../HorizonCanvas';
import type { RendererBackend } from '../../shaders/horizonShaders';

interface HeroArtworkProps {
  themeId: ThemeId;
  onBackendChange: (backend: RendererBackend) => void;
  flarePulse: number;
  introProgress: number;
  revealed: boolean;
}

/* ── Shared helper: attach a DPR-scaled animated Canvas2D ── */
function useCanvasLoop(
  draw: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    mx: number,
    my: number
  ) => void,
  deps: unknown[] = []
) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let raf = 0;
    let width = 1;
    let height = 1;
    let mx = 0.5;
    let my = 0.5;
    let tmx = 0.5;
    let tmy = 0.5;
    const start = performance.now();

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, width, height, prefersReduced ? 3.2 : (performance.now() - start) * 0.001, mx, my);
    };

    const onMove = (e: PointerEvent) => {
      tmx = Math.max(0, Math.min(1, e.clientX / Math.max(width, 1)));
      tmy = Math.max(0, Math.min(1, e.clientY / Math.max(height, 1)));
    };

    const loop = (now: number) => {
      if (disposed) return;
      mx += (tmx - mx) * 0.06;
      my += (tmy - my) * 0.06;
      draw(ctx, width, height, (now - start) * 0.001, mx, my);
      if (!prefersReduced) {
        raf = requestAnimationFrame(loop);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    if (!prefersReduced) {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}

/* ── 2. SMUDGE — Archival paper & molten orange-crimson-indigo ink trail ── */
function SmudgeCanvas() {
  const ref = useCanvasLoop((ctx, w, h, t, mx, my) => {
    // Clean off-white archival paper base
    ctx.fillStyle = '#eceae6';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper lighting vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.34, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, 'rgba(255,255,255,0.52)');
    grad.addColorStop(1, 'rgba(182,176,168,0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Zero-cost layered molten ink trail melting strictly DOWNWARD from Swapnil's baseline
    const sway = (mx - 0.5) * 32 + Math.sin(t * 0.55) * 12;
    const swayY = (my - 0.5) * 10;
    const originX = w * 0.51;
    const originY = h * 0.48 + swayY * 0.25;

    const layers: Array<{ color: string; offset: number; width: number; alpha: number }> = [
      { color: '#2b3254', offset: -74, width: Math.min(w * 0.34, 420), alpha: 0.14 },
      { color: '#1b1d34', offset: -46, width: Math.min(w * 0.26, 320), alpha: 0.24 },
      { color: '#14131c', offset: -14, width: Math.min(w * 0.2, 240), alpha: 0.48 },
      { color: '#0d0c12', offset: 12, width: Math.min(w * 0.14, 175), alpha: 0.86 },
      { color: '#ff4217', offset: 56, width: Math.min(w * 0.18, 220), alpha: 0.26 },
      { color: '#ff3614', offset: 42, width: Math.min(w * 0.11, 140), alpha: 0.72 },
      { color: '#f26a1b', offset: 68, width: Math.min(w * 0.08, 100), alpha: 0.6 },
      { color: '#e3194f', offset: 22, width: Math.min(w * 0.07, 88), alpha: 0.52 },
    ];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const l of layers) {
      ctx.globalAlpha = l.alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width;
      ctx.beginPath();
      ctx.moveTo(originX + l.offset * 0.45, originY);
      ctx.bezierCurveTo(
        originX + l.offset * 0.75 + sway * 0.5,
        originY + h * 0.16,
        originX + l.offset + sway + w * 0.1,
        h * 0.74,
        w * 0.72 + l.offset * 1.4 + sway * 1.25,
        h * 1.15
      );
      ctx.stroke();
    }
    ctx.restore();

    // Sweeping dark-to-vermilion bottom wave sweeping up from lower right
    ctx.save();
    const waveGrad = ctx.createLinearGradient(w * 0.18, h, w, h * 0.55);
    waveGrad.addColorStop(0, 'rgba(34, 42, 74, 0.56)');
    waveGrad.addColorStop(0.4, 'rgba(12, 11, 16, 0.94)');
    waveGrad.addColorStop(0.8, 'rgba(229, 34, 58, 0.88)');
    waveGrad.addColorStop(1, 'rgba(255, 92, 24, 0.92)');
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(-40, h + 40);
    ctx.bezierCurveTo(
      w * 0.24,
      h * 0.94 + swayY * 0.3,
      w * 0.5 + sway * 0.5,
      h * 0.65,
      w + 60,
      h * 0.58 + Math.sin(t * 0.45) * 12
    );
    ctx.lineTo(w + 60, h + 40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Archival paper grain fibers
    ctx.save();
    ctx.strokeStyle = 'rgba(25,22,20,0.09)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 48; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const x = rx * w;
      const y = ry * h;
      const ang = i * 1.3;
      const len = 6 + (i % 5) * 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();
  });

  return <canvas ref={ref} className="theme-bg-canvas theme-bg-canvas--soft" aria-hidden="true" />;
}

/* ── 3. SPECIMEN — Acid Y2K Rose Entomology Blueprint ── */
function SpecimenArtwork() {
  return (
    <div className="theme-art theme-art--specimen" aria-hidden="true">
      <div className="specimen-grid" />
      <div className="specimen-grain" />

      {/* Checkerboard Y2K bar */}
      <div className="specimen-checker" />

      {/* Scientific leader-line beetle illustration (original geometric linework) */}
      <svg className="specimen-beetle-svg" viewBox="0 0 800 620" fill="none">
        <defs>
          <radialGradient id="specGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c2526b" stopOpacity="0.46" />
            <stop offset="60%" stopColor="#7a263c" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#070406" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="470" cy="400" rx="280" ry="220" fill="url(#specGlow)" />

        {/* Coordinate crosshairs */}
        <path d="M90 120h620M90 520h620M180 60v500M640 60v500" stroke="#c2526b" strokeOpacity="0.25" strokeWidth="1" />

        {/* Stylized geometric beetle emblem (dorsal view right) */}
        <g transform="translate(615, 200) rotate(-14)" opacity="0.88">
          <rect x="-86" y="-66" width="172" height="132" stroke="#c2526b" strokeOpacity="0.45" strokeDasharray="3 4" />
          <ellipse cx="0" cy="4" rx="52" ry="38" fill="#6b1d34" stroke="#e892a8" strokeWidth="1.5" />
          <path d="M-50 4h100" stroke="#070406" strokeWidth="2.5" />
          <ellipse cx="-52" cy="4" rx="18" ry="26" fill="#8d2945" stroke="#e892a8" strokeWidth="1.3" />
          {/* Legs */}
          <path d="M-38 -22l-24 -22m24 52l-24 22M0 -34l8 -24m-8 76l8 24M32 -26l26 -20m-26 60l26 20" stroke="#e892a8" strokeWidth="1.6" strokeLinecap="round" />
          {/* Antennae */}
          <path d="M-68 -8c-18 -14 -24 -28 -16 -38M-68 16c-18 14 -24 28 -16 38" stroke="#f09bb0" strokeWidth="1.4" strokeLinecap="round" />
          <text x="58" y="84" fill="#e892a8" fontSize="13" fontStyle="italic" fontFamily="serif">5mm</text>
          <text x="94" y="-36" fill="#e892a8" fontSize="13" fontStyle="italic" fontFamily="serif">4mm</text>
        </g>

        {/* Bottom macro compound-eye / carapace arc */}
        <g transform="translate(400, 560)" opacity="0.84">
          <ellipse cx="0" cy="0" rx="220" ry="118" fill="#3a1020" stroke="#c2526b" strokeWidth="2" />
          <ellipse cx="-92" cy="-24" rx="44" ry="56" fill="#1a0912" stroke="#f09bb0" strokeWidth="1.6" />
          <ellipse cx="92" cy="-24" rx="44" ry="56" fill="#1a0912" stroke="#f09bb0" strokeWidth="1.6" />
          {/* Lattice dots inside carapace */}
          {Array.from({ length: 14 }).map((_, i) => (
            <circle key={i} cx={-180 + i * 28} cy={-38 + Math.sin(i * 1.1) * 18} r="5" fill="#d96b86" fillOpacity="0.45" />
          ))}
          {/* Antennae sweeping outward */}
          <path d="M-54 -84 C -120 -138, -210 -150, -290 -138" stroke="#e892a8" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.7" />
          <path d="M54 -84 C 120 -138, 210 -150, 290 -138" stroke="#e892a8" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.7" />
        </g>

        {/* Callout leader lines */}
        <g stroke="#e892a8" strokeOpacity="0.65" strokeWidth="1">
          <path d="M128 360v95h180" />
          <path d="M295 322v160h45" />
          <path d="M405 322v195" />
          <path d="M520 322v155h-55" />
          <path d="M675 380v105h-140" />
        </g>

        {/* Sparkle 4-pt stars */}
        {[
          [110, 270, 14],
          [690, 185, 18],
          [380, 210, 12],
          [735, 360, 11],
        ].map(([x, y, s], i) => (
          <path
            key={i}
            d={`M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z`}
            fill="#e892a8"
            fillOpacity="0.8"
          />
        ))}

        {/* Anatomy labels adapted to Swapnil's craft */}
        <g fill="#f3b2c2" fontFamily="Cormorant Garamond, Georgia, serif" fontStyle="italic" fontSize="20">
          <text x="95" y="346">Compiler</text>
          <text x="242" y="310">Ommatidia</text>
          <text x="382" y="310">Kernel</text>
          <text x="488" y="310">Shaders</text>
          <text x="646" y="366">Elytra</text>
        </g>
      </svg>
    </div>
  );
}

/* ── 4. AFTERGLOW — Hot Magenta Psy-Tech Neon Flyer ── */
function AfterglowCanvas() {
  const ref = useCanvasLoop((ctx, w, h, t, mx, my) => {
    // Deep violet base
    ctx.fillStyle = '#12041d';
    ctx.fillRect(0, 0, w, h);

    // Sweeping hot-magenta volumetric light beam descending across center
    const bx = w * 0.42 + (mx - 0.5) * 65;
    const beam = ctx.createRadialGradient(bx, h * 0.34, 24, w * 0.5, h * 0.45, Math.max(w, h) * 0.68);
    beam.addColorStop(0, 'rgba(255, 45, 148, 0.92)');
    beam.addColorStop(0.32, 'rgba(220, 20, 118, 0.72)');
    beam.addColorStop(0.68, 'rgba(92, 12, 86, 0.42)');
    beam.addColorStop(1, 'rgba(15, 4, 23, 0.05)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);

    // Tall glowing psy-tech chamber cylinders
    const cols = 4;
    for (let i = 0; i < cols; i++) {
      const cx = w * (0.26 + i * 0.16) + Math.sin(t * 0.7 + i) * 6;
      const cw = Math.min(w * 0.095, 110);
      const topY = h * (0.34 + (i % 2) * 0.04);
      const botY = h * 0.82;
      const cylGrad = ctx.createLinearGradient(cx - cw / 2, topY, cx + cw / 2, topY);
      cylGrad.addColorStop(0, 'rgba(255, 92, 180, 0.25)');
      cylGrad.addColorStop(0.5, 'rgba(255, 224, 242, 0.34)');
      cylGrad.addColorStop(1, 'rgba(255, 52, 138, 0.12)');
      ctx.fillStyle = cylGrad;
      ctx.fillRect(cx - cw / 2, topY, cw, botY - topY);

      ctx.strokeStyle = 'rgba(255, 185, 224, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, topY, cw / 2, 10, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle rising glow orb inside each chamber
      const orbY = botY - (((t * 28 + i * 95) % (botY - topY - 40)) + 20);
      const og = ctx.createRadialGradient(cx, orbY, 2, cx, orbY, cw * 0.65);
      og.addColorStop(0, 'rgba(255, 240, 248, 0.45)');
      og.addColorStop(1, 'rgba(255, 45, 148, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(cx, orbY, cw * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tilted cyber rings
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 255, 230, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.translate(w * 0.2 + (mx - 0.5) * 20, h * 0.34 + (my - 0.5) * 14);
    ctx.rotate(-0.28 + Math.sin(t * 0.6) * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Subtle yellow-orange edge bleed on left border (like flyer heat burn)
    const edge = ctx.createLinearGradient(0, h * 0.2, w * 0.18, h * 0.4);
    edge.addColorStop(0, 'rgba(255, 210, 74, 0.38)');
    edge.addColorStop(1, 'rgba(255, 52, 138, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, h * 0.18, w * 0.18, h * 0.52);

    // Photocopy horizontal scanline hiss
    ctx.fillStyle = 'rgba(12, 2, 18, 0.14)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
  });

  return <canvas ref={ref} className="theme-bg-canvas" aria-hidden="true" />;
}

/* ── 5. REQUIEM — Triple-Arch Cerulean Halftone Triptych ── */
function RequiemArtwork() {
  return (
    <div className="theme-art theme-art--requiem" aria-hidden="true">
      {/* Subtle grain + corner metadata lines */}
      <div className="requiem-frame">
        {/* Three gothic rounded arches revealing halftone cerulean sky & landscape */}
        <svg className="requiem-svg" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="reqSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e6f96" />
              <stop offset="52%" stopColor="#46a8c7" />
              <stop offset="100%" stopColor="#265058" />
            </linearGradient>
            <pattern id="reqHalftone" width="8" height="8" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="4" r="2.1" fill="#0e181d" fillOpacity="0.34" />
            </pattern>
            <clipPath id="archClip">
              <path d="M180 650 V310 A120 120 0 0 1 420 310 V650 Z" />
              <path d="M445 650 V185 A155 155 0 0 1 755 185 V650 Z" />
              <path d="M780 650 V310 A120 120 0 0 1 1020 310 V650 Z" />
            </clipPath>
          </defs>

          <rect width="1200" height="760" fill="#131415" />

          <g clipPath="url(#archClip)">
            <rect x="140" y="20" width="920" height="650" fill="url(#reqSky)" />
            {/* Stylized clouds */}
            <g fill="#d9eef5" fillOpacity="0.48">
              <ellipse cx="320" cy="440" rx="140" ry="52" />
              <ellipse cx="520" cy="520" rx="190" ry="62" />
              <ellipse cx="860" cy="430" rx="160" ry="48" />
            </g>
            {/* Cliff & classical cypress silhouettes */}
            <path d="M150 650 L240 490 L370 530 L480 410 L620 470 L780 390 L940 460 L1050 650 Z" fill="#1e2d31" />
            <path d="M150 650 L290 545 L510 560 L670 480 L890 515 L1050 650 Z" fill="#3a4c47" fillOpacity="0.82" />
            {/* Stylized classical arch ruin inside center panel */}
            <rect x="640" y="210" width="90" height="190" fill="#8f9c9f" fillOpacity="0.46" />
            <rect x="668" y="255" width="32" height="44" fill="#1e3c48" />
            {/* Trees canopy */}
            <circle cx="515" cy="245" r="88" fill="#1d2f2b" fillOpacity="0.86" />
            <circle cx="940" cy="310" r="95" fill="#182726" fillOpacity="0.88" />
            {/* Overlay Bayer halftone dot grid */}
            <rect x="140" y="20" width="920" height="650" fill="url(#reqHalftone)" />
          </g>

          {/* Wireframe globe crowned in center arch */}
          <g transform="translate(600, 148)" stroke="#ebe8e0" strokeOpacity="0.8" strokeWidth="1.5" fill="none">
            <ellipse cx="0" cy="0" rx="92" ry="30" />
            <ellipse cx="0" cy="0" rx="58" ry="30" />
            <ellipse cx="0" cy="0" rx="22" ry="30" />
            <line x1="-92" y1="0" x2="92" y2="0" />
            <line x1="0" y1="-30" x2="0" y2="30" />
          </g>

          {/* Corner orbital stars */}
          <g stroke="#ebe8e0" strokeOpacity="0.65" strokeWidth="1.2" fill="none">
            <circle cx="240" cy="145" r="24" strokeDasharray="3 4" />
            <circle cx="960" cy="145" r="24" strokeDasharray="3 4" />
            <path d="M240 112v66M207 145h66" />
            <path d="M960 112v66M927 145h66" />
          </g>

          {/* Bottom architectural barcode accent */}
          <g fill="#ebe8e0" fillOpacity="0.65" transform="translate(180, 672)">
            {Array.from({ length: 34 }).map((_, i) => (
              <rect key={i} x={i * 5.2} y="0" width={i % 3 === 0 ? 3 : 1.4} height="30" />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}

/* ── 6. ECLIPSE — Mythological Crimson Eclipse Celestial Orrery ── */
function EclipseArtwork() {
  return (
    <div className="theme-art theme-art--eclipse" aria-hidden="true">
      <svg className="eclipse-svg" viewBox="0 0 1200 820" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="eclSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ebe1cc" />
            <stop offset="34%" stopColor="#d7c9ae" />
            <stop offset="48%" stopColor="#273a47" />
            <stop offset="72%" stopColor="#6e1613" />
            <stop offset="100%" stopColor="#1e0607" />
          </linearGradient>
          <radialGradient id="eclSun" cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#9f1e18" />
            <stop offset="70%" stopColor="#560d0c" />
            <stop offset="100%" stopColor="#2b0606" />
          </radialGradient>
        </defs>

        <rect width="1200" height="820" fill="url(#eclSky)" />

        {/* Radiating golden sunbeams behind the crimson eclipse */}
        <g stroke="#e9cc8c" strokeOpacity="0.58" transform="translate(600, 185)">
          {Array.from({ length: 54 }).map((_, i) => {
            const ang = (Math.PI * 2 * i) / 54;
            const len = i % 3 === 0 ? 390 : 260;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * 95}
                y1={Math.sin(ang) * 95}
                x2={Math.cos(ang) * len}
                y2={Math.sin(ang) * len}
                strokeWidth={i % 3 === 0 ? 1.5 : 0.8}
              />
            );
          })}
        </g>

        {/* Top giant crimson eclipse disk */}
        <circle cx="600" cy="185" r="108" fill="url(#eclSun)" stroke="#e9cc8c" strokeWidth="1.6" />

        {/* Sweeping etched clouds / slate waves */}
        <path d="M0 355 Q190 250 380 345 T760 330 T1200 320 V560 H0 Z" fill="#1d2b34" fillOpacity="0.88" />
        <path d="M0 435 Q240 335 470 430 T980 395 L1200 420 V820 H0 Z" fill="#5e1311" fillOpacity="0.88" />
        <path d="M0 540 Q280 480 600 580 T1200 510 V820 H0 Z" fill="#230708" fillOpacity="0.9" />

        {/* Twin horizon silhouette cliffs */}
        <path d="M0 295 H155 L210 380 H0 Z" fill="#160c0e" />
        <path d="M1200 295 H1045 L990 380 H1200 Z" fill="#160c0e" />

        {/* Vertical golden planetary orrery alignment */}
        <g stroke="#e9cc8c" fill="none" strokeOpacity="0.72">
          <line x1="600" y1="60" x2="600" y2="790" strokeWidth="1.1" />
          <circle cx="600" cy="545" r="118" strokeWidth="1.1" />
          <circle cx="600" cy="545" r="78" strokeDasharray="3 5" strokeWidth="0.9" />
          <circle cx="600" cy="545" r="36" strokeWidth="1.2" />
          {/* Secondary crimson planet inside lower left */}
          <circle cx="435" cy="485" r="46" fill="#7c1814" stroke="#e9cc8c" strokeWidth="1.2" />
          {/* Alignment beads (skipping the center headline band so `me:` stays crisp) */}
          {[320, 545, 650, 725].map((y, idx) => (
            <circle
              key={y}
              cx="600"
              cy={y}
              r={idx === 1 ? 9 : idx === 2 ? 18 : 6}
              fill={idx % 2 === 0 ? '#e9cc8c' : '#2a0909'}
              stroke="#e9cc8c"
              strokeWidth="1.3"
            />
          ))}
          {/* Diagonal triangle astrolabe vectors */}
          <path d="M600 185 L180 790 M600 185 L1020 790" strokeOpacity="0.34" />
        </g>

        {/* Bottom compass starburst */}
        <g transform="translate(600, 742)" fill="#e9cc8c" opacity="0.9">
          <circle r="22" fill="#150506" stroke="#e9cc8c" strokeWidth="1.5" />
          <path d="M0 -18 L4 -4 L18 0 L4 4 L0 18 L-4 4 L-18 0 L-4 -4 Z" />
        </g>
      </svg>
    </div>
  );
}

/* ── 7. SURGE — Swiss-Grid Iridescent & Vermilion Static Collage ── */
function SurgeCanvas() {
  const ref = useCanvasLoop((ctx, w, h, t, mx, my) => {
    const splitX = w * 0.5;
    const midY = h * 0.46;
    const botY = h * 0.7;

    // Panel 1 (top-left): Iridescent blue-white-amber optical lens wave
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, midY);
    ctx.clip();
    const g1 = ctx.createRadialGradient(
      splitX * 0.25,
      midY * 0.9,
      Math.min(w, h) * 0.08,
      splitX * 0.45 + (mx - 0.5) * 40,
      midY * 0.55 + Math.sin(t * 0.8) * 18,
      Math.max(splitX, midY) * 1.1
    );
    g1.addColorStop(0, '#050814');
    g1.addColorStop(0.32, '#0c1638');
    g1.addColorStop(0.55, '#2b88ff');
    g1.addColorStop(0.72, '#fff9ee');
    g1.addColorStop(0.86, '#ff6a1f');
    g1.addColorStop(1, '#12224d');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, splitX, midY);
    ctx.restore();

    // Panel 2 (top-right): Vermilion-orange & cobalt CRT surge stripes
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, midY);
    ctx.clip();
    ctx.fillStyle = '#070e2e';
    ctx.fillRect(splitX, 0, w - splitX, midY);
    for (let i = 0; i < 8; i++) {
      const y = (i / 8) * midY + Math.sin(t * 1.2 + i * 0.7) * 14;
      const bg = ctx.createLinearGradient(splitX, y - 34, w, y + 34);
      bg.addColorStop(0, 'rgba(255, 68, 18, 0.9)');
      bg.addColorStop(0.45, 'rgba(255, 118, 42, 0.82)');
      bg.addColorStop(0.72, 'rgba(84, 178, 224, 0.65)');
      bg.addColorStop(1, 'rgba(7, 14, 46, 0.95)');
      ctx.fillStyle = bg;
      ctx.save();
      ctx.translate(splitX + (w - splitX) * 0.5, y);
      ctx.rotate(-0.18 + Math.sin(t * 0.4 + i) * 0.04);
      ctx.fillRect(-w * 0.6, -16, w * 1.2, 30);
      ctx.restore();
    }
    ctx.restore();

    // Panel 3 (mid-left): Vertical cobalt & crimson interference bars
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, midY, splitX, botY - midY);
    ctx.clip();
    const g3 = ctx.createLinearGradient(0, midY, splitX, botY);
    g3.addColorStop(0, '#0026ff');
    g3.addColorStop(0.55, '#0795ff');
    g3.addColorStop(1, '#08112e');
    ctx.fillStyle = g3;
    ctx.fillRect(0, midY, splitX, botY - midY);
    for (let i = 0; i < 16; i++) {
      const bx = i * (splitX / 12) - ((t * 22) % (splitX / 12));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 58, 18, 0.86)' : 'rgba(255, 108, 44, 0.35)';
      ctx.fillRect(bx, midY, 10, botY - midY);
    }
    ctx.restore();

    // Panel 4 (mid-right): Soft cobalt & coral mist form
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, midY, w - splitX, botY - midY);
    ctx.clip();
    const g4 = ctx.createLinearGradient(splitX, midY, w, botY);
    g4.addColorStop(0, '#ff6842');
    g4.addColorStop(0.5, '#3b58d9');
    g4.addColorStop(1, '#12296e');
    ctx.fillStyle = g4;
    ctx.fillRect(splitX, midY, w - splitX, botY - midY);
    const mistGrad = ctx.createRadialGradient(
      splitX + (w - splitX) * 0.48 + (my - 0.5) * 30,
      midY + (botY - midY) * 0.58,
      10,
      splitX + (w - splitX) * 0.48 + (my - 0.5) * 30,
      midY + (botY - midY) * 0.58,
      165
    );
    mistGrad.addColorStop(0, 'rgba(28, 72, 210, 0.85)');
    mistGrad.addColorStop(0.6, 'rgba(28, 72, 210, 0.35)');
    mistGrad.addColorStop(1, 'rgba(28, 72, 210, 0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(splitX, midY, w - splitX, botY - midY);
    ctx.restore();

    // Panel 5 (bottom-left): Molten black-to-vermilion marble swirl
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, botY, splitX, h - botY);
    ctx.clip();
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, botY, splitX, h - botY);
    const g5 = ctx.createLinearGradient(splitX * 0.3, botY, splitX, h);
    g5.addColorStop(0, 'rgba(255, 128, 48, 0.92)');
    g5.addColorStop(0.5, 'rgba(220, 44, 18, 0.88)');
    g5.addColorStop(1, 'rgba(18, 12, 16, 0.95)');
    ctx.fillStyle = g5;
    ctx.beginPath();
    ctx.moveTo(splitX * 0.58, botY);
    ctx.bezierCurveTo(splitX * 0.32, botY + 80, splitX * 0.78, h - 40, splitX * 0.44, h);
    ctx.lineTo(splitX, h);
    ctx.lineTo(splitX, botY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Panel 6 (bottom-right): Iridescent cream-cyan liquid horizon
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, botY, w - splitX, h - botY);
    ctx.clip();
    const g6 = ctx.createRadialGradient(splitX + (w - splitX) * 0.45, botY + 40, 20, splitX + (w - splitX) * 0.5, h, Math.max(splitX, h - botY));
    g6.addColorStop(0, '#fff4df');
    g6.addColorStop(0.35, '#29b6ff');
    g6.addColorStop(0.68, '#081845');
    g6.addColorStop(1, '#ff7326');
    ctx.fillStyle = g6;
    ctx.fillRect(splitX, botY, w - splitX, h - botY);
    ctx.restore();

    // Crisp hairline collage grid dividers
    ctx.strokeStyle = 'rgba(241, 246, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.moveTo(0, botY);
    ctx.lineTo(w, botY);
    ctx.stroke();

    // Subtle dark readability scrim so overlaid text stays crystal clear
    ctx.fillStyle = 'rgba(5, 9, 22, 0.28)';
    ctx.fillRect(0, 0, w, h);
  });

  return <canvas ref={ref} className="theme-bg-canvas" aria-hidden="true" />;
}

/* ── 8. VORTEX — Op-Art Hypnotic Spiral Tunnel + Amethyst Haze ── */
function VortexCanvas() {
  const ref = useCanvasLoop((ctx, w, h, t, mx, my) => {
    const cx = w * 0.5 + (mx - 0.5) * 48;
    const cy = h * 0.48 + (my - 0.5) * 38;
    const maxR = Math.hypot(w, h) * 0.82;

    ctx.fillStyle = '#09060e';
    ctx.fillRect(0, 0, w, h);

    // Radiating curved op-art black & chalk-white spiral stripes
    const arms = 20;
    const rot = t * 0.22;
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < arms; i++) {
      const a0 = (i / arms) * Math.PI * 2 + rot;
      const a1 = ((i + 0.52) / arms) * Math.PI * 2 + rot;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const steps = 48;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = f * maxR;
        const twist = Math.sin(f * 3.1) * 0.62 + f * 1.15;
        ctx.lineTo(Math.cos(a0 + twist) * r, Math.sin(a0 + twist) * r);
      }
      for (let s = steps; s >= 0; s--) {
        const f = s / steps;
        const r = f * maxR;
        const twist = Math.sin(f * 3.1) * 0.62 + f * 1.15;
        ctx.lineTo(Math.cos(a1 + twist) * r, Math.sin(a1 + twist) * r);
      }
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#edeaf4' : '#0b0811';
      ctx.fill();
    }
    ctx.restore();

    // Violet-amethyst depth haze glow pulling eye into center
    const haze = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.54);
    haze.addColorStop(0, 'rgba(138, 79, 255, 0.72)');
    haze.addColorStop(0.28, 'rgba(90, 42, 178, 0.44)');
    haze.addColorStop(0.68, 'rgba(10, 6, 18, 0.55)');
    haze.addColorStop(1, 'rgba(6, 4, 10, 0.78)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    // Original mischievous horned shadow-spirit silhouette subtly bobbing near center
    const bob = Math.sin(t * 2.1) * 7;
    const gx = w * 0.5 + (mx - 0.5) * 16;
    const gy = h * 0.55 + bob;
    const gs = Math.min(w, h) * 0.088;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.fillStyle = '#1b1128';
    ctx.shadowColor = 'rgba(168, 120, 255, 0.55)';
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(0, 0, gs * 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Draw each horn as its own path so winding order never cuts a notch out
    ctx.beginPath();
    ctx.moveTo(-gs * 0.58, -gs * 0.25);
    ctx.lineTo(-gs * 0.78, -gs * 1.05);
    ctx.lineTo(-gs * 0.14, -gs * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(gs * 0.58, -gs * 0.25);
    ctx.lineTo(gs * 0.78, -gs * 1.05);
    ctx.lineTo(gs * 0.14, -gs * 0.62);
    ctx.closePath();
    ctx.fill();

    // Glowing crimson slanted eyes
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#f43f5e';
    ctx.fillStyle = '#ef3353';
    ctx.beginPath();
    ctx.moveTo(-gs * 0.36, -gs * 0.1);
    ctx.lineTo(-gs * 0.1, -gs * 0.02);
    ctx.lineTo(-gs * 0.32, gs * 0.1);
    ctx.closePath();
    ctx.moveTo(gs * 0.36, -gs * 0.1);
    ctx.lineTo(gs * 0.1, -gs * 0.02);
    ctx.lineTo(gs * 0.32, gs * 0.1);
    ctx.closePath();
    ctx.fill();

    // Grin
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#efeaf8';
    ctx.lineWidth = Math.max(2, gs * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, gs * 0.16, gs * 0.32, 0.18, Math.PI - 0.18);
    ctx.stroke();
    ctx.restore();
  });

  return <canvas ref={ref} className="theme-bg-canvas" aria-hidden="true" />;
}

/* ── 9. CYANOTYPE — Alt-Rock Xerox Cross Collage ── */
function CyanotypeArtwork() {
  return (
    <div className="theme-art theme-art--cyanotype" aria-hidden="true">
      <div className="cyanotype-grain" />
      <div className="cyanotype-cross-v">
        <div className="cyanotype-halftone" />
        <div className="cyanotype-cloud cyanotype-cloud--1" />
        <div className="cyanotype-cloud cyanotype-cloud--2" />
      </div>
      <div className="cyanotype-cross-h">
        <div className="cyanotype-halftone" />
        <div className="cyanotype-cloud cyanotype-cloud--3" />
      </div>
      <div className="cyanotype-vignette" />
    </div>
  );
}

/* ── 10. FLARE — VHS Black & Upward Liquify Fire Plumes ── */
function FlareCanvas() {
  const ref = useCanvasLoop((ctx, w, h, t, mx) => {
    ctx.fillStyle = '#09080b';
    ctx.fillRect(0, 0, w, h);

    // Tall vertical incandescent fire-smear streaks rising out of the center wordmark
    const baseY = h * 0.66;
    const spanW = Math.min(w * 0.66, 780);
    const startX = (w - spanW) * 0.5;
    const streaks = 26;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < streaks; i++) {
      const f = i / (streaks - 1);
      const sx = startX + f * spanW;
      const sway = Math.sin(t * 1.4 + i * 0.85) * 10 + (mx - 0.5) * 26 * (1 - f * 0.25);
      const plumeH = h * (0.42 + 0.36 * Math.abs(Math.sin(i * 1.7 + 0.5)));
      const colW = 14 + (i % 4) * 12;

      const grad = ctx.createLinearGradient(sx, baseY + 18, sx + sway, baseY - plumeH);
      grad.addColorStop(0, 'rgba(122, 92, 245, 0.58)');
      grad.addColorStop(0.14, 'rgba(255, 226, 200, 0.62)');
      grad.addColorStop(0.32, 'rgba(255, 168, 82, 0.66)');
      grad.addColorStop(0.58, 'rgba(240, 62, 28, 0.64)');
      grad.addColorStop(0.84, 'rgba(164, 24, 52, 0.34)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - colW * 0.55, baseY + 14);
      ctx.quadraticCurveTo(sx + sway * 0.45 - colW * 0.25, baseY - plumeH * 0.48, sx + sway, baseY - plumeH);
      ctx.quadraticCurveTo(sx + sway * 0.45 + colW * 0.4, baseY - plumeH * 0.48, sx + colW * 0.55, baseY + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft warm-violet aura directly beneath letter baseline (kept subdued so white SWAPNIL stays razor-sharp)
    const aura = ctx.createRadialGradient(w * 0.5, baseY - 12, 16, w * 0.5, baseY - 12, Math.min(w * 0.44, 460));
    aura.addColorStop(0, 'rgba(255, 178, 130, 0.22)');
    aura.addColorStop(0.45, 'rgba(132, 96, 240, 0.14)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Floating VHS film dust specks
    ctx.fillStyle = 'rgba(255, 245, 232, 0.48)';
    for (let i = 0; i < 60; i++) {
      const rx = ((Math.sin(i * 91.7 + Math.floor(t * 2)) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 47.3) * 43758.5453) % 1 + 1) % 1;
      const sz = i % 7 === 0 ? 2.4 : 1.1;
      ctx.fillRect(rx * w, ry * h, sz, sz);
    }
  });

  return <canvas ref={ref} className="theme-bg-canvas theme-bg-canvas--flare" aria-hidden="true" />;
}

export function HeroArtwork({
  themeId,
  onBackendChange,
  flarePulse,
  introProgress,
  revealed,
}: HeroArtworkProps) {
  useEffect(() => {
    if (themeId !== 'horizon') {
      onBackendChange('canvas2d');
    }
  }, [themeId, onBackendChange]);

  if (themeId === 'horizon') {
    return (
      <HorizonCanvas
        onBackendChange={onBackendChange}
        flarePulse={flarePulse}
        introProgress={introProgress}
        revealed={revealed}
      />
    );
  }

  return (
    <div className="horizon-canvas-layer" aria-hidden="true">
      {themeId === 'smudge' && <SmudgeCanvas />}
      {themeId === 'specimen' && <SpecimenArtwork />}
      {themeId === 'afterglow' && <AfterglowCanvas />}
      {themeId === 'requiem' && <RequiemArtwork />}
      {themeId === 'eclipse' && <EclipseArtwork />}
      {themeId === 'surge' && <SurgeCanvas />}
      {themeId === 'vortex' && <VortexCanvas />}
      {themeId === 'cyanotype' && <CyanotypeArtwork />}
      {themeId === 'flare' && <FlareCanvas />}
    </div>
  );
}

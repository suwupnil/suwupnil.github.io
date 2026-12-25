import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ThemeConfig } from '../data/themes';
import './PreloaderMorph.css';

interface PreloaderMorphProps {
  runKey: number;
  theme: ThemeConfig;
  onPhaseChange: (phase: 'loading' | 'splitting' | 'done') => void;
  onIntroProgress: (p: number) => void;
}

interface FlightSpec {
  id: 'name' | 'email' | 'handle';
  text: string;
  startX: number;
  startY: number;
  startFontSize: number;
  endX: number;
  endY: number;
  endFontSize: number;
  endFontFamily: string;
  endFontWeight: string;
  endFontStyle: string;
  endTextTransform: string;
  endLetterSpacing: string;
  endColor: string;
  startColor: string;
  curveX: number;
  curveY: number;
  delay: number;
  duration: number;
  strokeColor: string;
}

function isTransparentColor(color: string): boolean {
  const normalized = color.replace(/\s+/g, '').toLowerCase();
  return (
    !normalized ||
    normalized === 'transparent' ||
    normalized === 'rgba(0,0,0,0)' ||
    normalized === 'hsla(0,0%,0%,0)'
  );
}

const LOAD_DURATION_MS = 2150;
const MORPH_DURATION_MS = 1220;
const REDUCED_HOLD_MS = 2000;
const REDUCED_FADE_MS = 380;

function easeLoadProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < 0.7) {
    const n = t / 0.7;
    return 0.78 * (1 - Math.pow(1 - n, 2.3));
  }
  const n = (t - 0.7) / 0.3;
  return 0.78 + 0.22 * (n * n * (3 - 2 * n));
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

export function PreloaderMorph({
  runKey,
  theme,
  onPhaseChange,
  onIntroProgress,
}: PreloaderMorphProps) {
  const [phase, setPhase] = useState<'loading' | 'splitting'>('loading');
  const [charge, setCharge] = useState(0);
  const [splitP, setSplitP] = useState(0);
  const [reducedMode, setReducedMode] = useState(false);
  const [flights, setFlights] = useState<FlightSpec[]>([]);

  const pnilRef = useRef<HTMLSpanElement>(null);
  const fullWordRef = useRef<HTMLDivElement>(null);
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onIntroProgressRef = useRef(onIntroProgress);
  const themeRef = useRef(theme);
  onPhaseChangeRef.current = onPhaseChange;
  onIntroProgressRef.current = onIntroProgress;
  themeRef.current = theme;

  const measureFlights = (): FlightSpec[] => {
    const pnilEl = pnilRef.current;
    const fullEl = fullWordRef.current;
    if (!pnilEl || !fullEl) return [];

    const pnilRect = pnilEl.getBoundingClientRect();
    const fullRect = fullEl.getBoundingClientRect();
    const preloaderStyle = getComputedStyle(pnilEl);
    const startFs = parseFloat(preloaderStyle.fontSize) || 64;
    const tVars = themeRef.current.vars;

    const specs: FlightSpec[] = [];

    const pushSpec = (
      id: FlightSpec['id'],
      selector: string,
      text: string,
      originRect: DOMRect,
      curveX: number,
      curveY: number,
      delay: number,
      duration: number,
      startColor: string,
      strokeColor: string
    ) => {
      const target = document.querySelector(selector) as HTMLElement | null;
      if (!target) return;
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      // Ignore off-screen mobile elements outside reasonable viewport bounds
      if (r.bottom < -60 || r.top > window.innerHeight + 220) return;
      const cs = getComputedStyle(target);
      const resolvedEndColor = isTransparentColor(cs.color) ? startColor : cs.color;
      specs.push({
        id,
        text,
        startX: originRect.left + originRect.width / 2,
        startY: originRect.top + originRect.height / 2,
        startFontSize: startFs,
        endX: r.left + r.width / 2,
        endY: r.top + r.height / 2,
        endFontSize: parseFloat(cs.fontSize) || startFs * 0.6,
        endFontFamily: cs.fontFamily,
        endFontWeight: cs.fontWeight,
        endFontStyle: cs.fontStyle,
        endTextTransform: cs.textTransform,
        endLetterSpacing: cs.letterSpacing,
        endColor: resolvedEndColor,
        startColor,
        curveX,
        curveY,
        delay,
        duration,
        strokeColor,
      });
    };

    // 1. pnil -> me: Swa[pnil]
    pushSpec(
      'name',
      '[data-morph-target="name-pnil"]',
      'pnil',
      pnilRect,
      -55,
      -70,
      0.0,
      0.72,
      tVars['--preloader-accent'] || '#f29945',
      tVars['--solar'] || '#f29945'
    );

    // 2. pnil.me -> contact: sw@[pnil.me]
    pushSpec(
      'email',
      '[data-morph-target="email-pnilme"]',
      'pnil.me',
      fullRect,
      65,
      48,
      0.1,
      0.78,
      tVars['--preloader-ink'] || '#f4ece4',
      tVars['--solar-light'] || '#f8c47b'
    );

    // 3. pnil -> suwu[pnil]
    pushSpec(
      'handle',
      '[data-morph-target="handle-pnil"]',
      'pnil',
      pnilRect,
      -90,
      78,
      0.16,
      0.8,
      tVars['--preloader-accent-2'] || '#eb93ba',
      tVars['--orchid-soft'] || '#eb93ba'
    );

    return specs;
  };

  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMode(prefersReduced);
    setPhase('loading');
    setCharge(0);
    setSplitP(0);
    setFlights([]);
    onIntroProgressRef.current(0);

    const loadMs = prefersReduced ? REDUCED_HOLD_MS : LOAD_DURATION_MS;
    const splitMs = prefersReduced ? REDUCED_FADE_MS : MORPH_DURATION_MS;

    let disposed = false;
    let rafId = 0;
    let phaseSwitched = false;
    const startTime = performance.now();

    const remeasureIfActive = () => {
      if (!disposed && phaseSwitched && !prefersReduced) {
        setFlights(measureFlights());
      }
    };

    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(remeasureIfActive).catch(() => {});
    }
    window.addEventListener('resize', remeasureIfActive, { passive: true });

    const tick = (now: number) => {
      const elapsed = now - startTime;

      if (elapsed < loadMs) {
        const raw = Math.min(1, elapsed / loadMs);
        const eased = prefersReduced ? raw : easeLoadProgress(raw);
        setCharge(eased);
        if (eased > 0.85 && !prefersReduced) {
          onIntroProgressRef.current(((eased - 0.85) / 0.15) * 0.08);
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (!phaseSwitched) {
        phaseSwitched = true;
        setCharge(1);
        if (!prefersReduced) {
          setFlights(measureFlights());
        }
        setPhase('splitting');
        onPhaseChangeRef.current('splitting');
      }

      const splitElapsed = elapsed - loadMs;
      const splitRaw = Math.min(1, splitElapsed / splitMs);
      const splitEased = prefersReduced ? splitRaw : easeOutExpo(splitRaw);

      setSplitP(splitRaw);
      const canvasProgress = prefersReduced
        ? splitRaw
        : Math.min(1, 0.08 + splitEased * 0.92);
      onIntroProgressRef.current(canvasProgress);

      if (splitRaw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        onIntroProgressRef.current(1);
        onPhaseChangeRef.current('done');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', remeasureIfActive);
    };
  }, [runKey]);

  const pct = Math.min(100, Math.round(charge * 100));
  const pctFormatted = String(pct).padStart(2, '0');
  const isSplitting = phase === 'splitting';
  const stageOpacity = reducedMode && isSplitting ? 1 - splitP : 1;

  // Shutter reveal animation per theme preloaderStyle
  const shutterMove = reducedMode ? 0 : easeInOutCubic(Math.min(1, splitP * 1.18)) * 104;
  const shutterStyle = (which: 'top' | 'bottom'): React.CSSProperties => {
    if (reducedMode) return {};
    switch (theme.preloaderStyle) {
      case 'curtain-v':
        return {
          top: 0,
          bottom: 0,
          height: '100%',
          width: '50.2%',
          left: which === 'top' ? 0 : '50%',
          right: 'auto',
          transform: `translate3d(${which === 'top' ? -shutterMove : shutterMove}%, 0, 0)`,
        };
      case 'wipe-up':
        return which === 'top'
          ? { top: 0, height: '100%', transform: `translate3d(0, ${-shutterMove}%, 0)` }
          : { opacity: 0, pointerEvents: 'none' };
      case 'iris': {
        const radius = Math.pow(splitP, 1.45) * 145;
        return which === 'top'
          ? {
              top: 0,
              height: '100%',
              background: 'var(--preloader-bg)',
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%)`,
              opacity: Math.max(0, 1 - splitP * 1.15),
              transform: `scale(${1 + splitP * 0.08})`,
              maskImage: `radial-gradient(circle at 50% 50%, transparent ${radius}%, black ${radius + 2.5}%)`,
              WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${radius}%, black ${radius + 2.5}%)`,
            }
          : { opacity: 0, pointerEvents: 'none' };
      }
      case 'glitch':
        return {
          transform:
            which === 'top'
              ? `translate3d(${splitP * 18}%, ${-shutterMove}%, 0)`
              : `translate3d(${-splitP * 18}%, ${shutterMove}%, 0)`,
          opacity: Math.max(0, 1 - splitP * 1.1),
        };
      case 'split-h':
      default:
        return {
          transform: `translate3d(0, ${which === 'top' ? -shutterMove : shutterMove}%, 0)`,
        };
    }
  };

  const slitOpacity = isSplitting ? Math.max(0, 1 - splitP * 2.6) : 1;
  const readoutOpacity = isSplitting ? Math.max(0, 1 - splitP * 3.4) : 1;
  const revealClip = `inset(0 ${(1 - charge) * 100}% 0 0)`;

  const shimmerCenter = charge * 118 - 9;
  const shimmerMask = `linear-gradient(100deg, transparent ${shimmerCenter - 26}%, rgba(0,0,0,0.95) ${shimmerCenter - 4}%, rgba(0,0,0,1) ${shimmerCenter + 5}%, transparent ${shimmerCenter + 24}%)`;

  return (
    <div
      className={`preloader-stage preloader-stage--${theme.preloaderStyle}${
        isSplitting ? ' preloader-stage--splitting' : ''
      }`}
      style={{ opacity: stageOpacity }}
      role="status"
      aria-live="polite"
      aria-label={`Loading pnil.me ${pctFormatted} percent`}
    >
      {/* Directional shutter curtain(s) matching the active theme */}
      <div
        className="preloader-shutter preloader-shutter--top"
        style={shutterStyle('top')}
        aria-hidden="true"
      >
        <span className="preloader-shutter-rim" />
      </div>

      <div
        className="preloader-shutter preloader-shutter--bottom"
        style={shutterStyle('bottom')}
        aria-hidden="true"
      >
        <span className="preloader-shutter-rim" />
      </div>

      {/* Center horizon charge slit */}
      <div
        className="preloader-slit"
        style={{ opacity: slitOpacity }}
        aria-hidden="true"
      >
        <div
          className="preloader-slit-fill"
          style={{ transform: `scaleX(${charge})` }}
        />
        {charge > 0.01 && charge < 1 && (
          <span
            className="preloader-slit-head"
            style={{ left: `${charge * 100}%` }}
          />
        )}
      </div>

      {/* Center loading wordmark (hidden during split while flying clones take over!) */}
      <div
        className="preloader-center"
        style={{
          opacity: isSplitting && flights.length > 0 && !reducedMode ? 0 : isSplitting ? Math.max(0, 1 - splitP * 2.5) : 1,
        }}
        aria-hidden="true"
      >
        <div ref={fullWordRef} className="preloader-wordmark-wrap">
          <div className="preloader-word-base">
            <span>pnil.me</span>
          </div>

          <div
            className="preloader-word-fill"
            style={{ clipPath: isSplitting ? 'none' : revealClip }}
          >
            <span ref={pnilRef} className="preloader-glyph-pnil">
              pnil
            </span>
            <span className="preloader-glyph-me">.me</span>
          </div>

          {!isSplitting && !reducedMode && (
            <div
              className="preloader-word-halftone"
              style={{
                maskImage: shimmerMask,
                WebkitMaskImage: shimmerMask,
                clipPath: revealClip,
                opacity: 0.45 + charge * 0.55,
              }}
            >
              pnil.me
            </div>
          )}
        </div>
      </div>

      {/* Live SVG guide ribbons + flying clones morphing pnil.me -> me: Swapnil / sw@pnil.me / suwupnil */}
      {isSplitting && !reducedMode && flights.length > 0 && (
        <div className="preloader-morph-layer" aria-hidden="true">
          <svg
            className="preloader-morph-trails"
            viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
            preserveAspectRatio="none"
          >
            {flights.map((f) => {
              const localRaw = (splitP - f.delay) / f.duration;
              const local = Math.max(0, Math.min(1, localRaw));
              const ctrlX = (f.startX + f.endX) * 0.5 + f.curveX;
              const ctrlY = (f.startY + f.endY) * 0.5 + f.curveY;
              const trailOpacity =
                local <= 0 ? 0 : local < 0.7 ? Math.sin((local / 0.7) * Math.PI) * 0.55 : Math.max(0, (1 - local) * 1.4);
              const d = `M ${f.startX} ${f.startY} Q ${ctrlX} ${ctrlY} ${f.endX} ${f.endY}`;
              return (
                <path
                  key={`trail-${f.id}`}
                  d={d}
                  fill="none"
                  stroke={f.strokeColor}
                  strokeWidth={f.id === 'name' ? 2.2 : 1.5}
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                  opacity={trailOpacity}
                />
              );
            })}
          </svg>

          {flights.map((f) => {
            const localRaw = (splitP - f.delay) / f.duration;
            const local = Math.max(0, Math.min(1, localRaw));
            const e = easeInOutCubic(local);
            const ctrlX = (f.startX + f.endX) * 0.5 + f.curveX;
            const ctrlY = (f.startY + f.endY) * 0.5 + f.curveY;
            const x = quadBezier(f.startX, ctrlX, f.endX, e);
            const y = quadBezier(f.startY, ctrlY, f.endY, e);
            const fs = f.startFontSize + (f.endFontSize - f.startFontSize) * e;
            // Subtle crisp glow halo mid-flight, fading to zero at docking
            const glowAlpha = Math.sin(e * Math.PI) * 0.65;
            // Clean quick fade-in for staggered clones so they peel off pnil.me instead of piling up
            const entryFade = f.id === 'name' ? 1 : Math.min(1, Math.max(0, (localRaw + 0.04) / 0.14));
            // Crossfade smoothly into exact underlying hero DOM text during final 10%
            const exitFade =
              localRaw >= 1
                ? 0
                : localRaw > 0.9
                ? 1 - (localRaw - 0.9) / 0.1
                : 1;
            const cloneOpacity = entryFade * exitFade;

            return (
              <span
                key={`clone-${f.id}`}
                className={`preloader-morph-clone preloader-morph-clone--${f.id}`}
                style={{
                  left: `${x}px`,
                  top: `${y}px`,
                  fontSize: `${fs}px`,
                  fontFamily: f.endFontFamily,
                  fontWeight: f.endFontWeight,
                  fontStyle: f.endFontStyle,
                  textTransform: f.endTextTransform as React.CSSProperties['textTransform'],
                  letterSpacing: f.endLetterSpacing,
                  color: e < 0.3 ? f.startColor : f.endColor,
                  opacity: cloneOpacity,
                  textShadow:
                    glowAlpha > 0.05
                      ? `0 0 ${Math.round(28 * glowAlpha)}px ${f.strokeColor}`
                      : 'none',
                  transform: `translate(-50%, -50%) scale(${1 + Math.sin(e * Math.PI) * 0.06})`,
                }}
              >
                {f.text}
              </span>
            );
          })}
        </div>
      )}

      {/* Tabular numeric charge readout */}
      <div className="preloader-readout" style={{ opacity: readoutOpacity }}>
        <span className="preloader-readout-label">{theme.slug}</span>
        <span className="tabular">{pctFormatted}</span>
      </div>

      {/* Subtle status footer */}
      <div className="preloader-status" style={{ opacity: readoutOpacity }}>
        <span className="preloader-status-dot" aria-hidden="true" />
        <span>{pct >= 100 ? 'morphing pnil' : theme.preloaderLabel}</span>
      </div>
    </div>
  );
}

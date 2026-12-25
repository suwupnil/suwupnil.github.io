import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { ThemeConfig } from '../data/themes';
import type { MorphTargetId } from './themes/heroes/types';
import './PreloaderMorph.css';

interface PreloaderMorphProps {
  runKey: number;
  theme: ThemeConfig;
  onPhaseChange: (phase: 'loading' | 'splitting' | 'done') => void;
  onIntroProgress: (p: number) => void;
  onMorphTargetLand?: (id: MorphTargetId) => void;
}

interface FlightSpec {
  id: MorphTargetId;
  selector: string;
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
  endLetterSpacingPx: number;
  endLineHeightRatio: number;
  endColor: string;
  startColor: string;
  curveX: number;
  curveY: number;
  delay: number;
  duration: number;
  strokeColor: string;
  /** Render at the larger font size so GPU scaling never upscales small bitmaps */
  renderFontSize: number;
}

const ALL_TARGET_IDS: MorphTargetId[] = ['name', 'email', 'handle'];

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

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function PreloaderMorph({
  runKey,
  theme,
  onPhaseChange,
  onIntroProgress,
  onMorphTargetLand,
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
  const onMorphTargetLandRef = useRef(onMorphTargetLand);
  const themeRef = useRef(theme);
  const tickCountRef = useRef(0);
  const landedFrameRef = useRef<Partial<Record<MorphTargetId, number>>>({});
  const flightsRef = useRef<FlightSpec[]>([]);
  const resyncedRef = useRef(false);

  onPhaseChangeRef.current = onPhaseChange;
  onIntroProgressRef.current = onIntroProgress;
  onMorphTargetLandRef.current = onMorphTargetLand;
  themeRef.current = theme;

  const measureFlights = (): { specs: FlightSpec[]; skipped: MorphTargetId[] } => {
    const pnilEl = pnilRef.current;
    const fullEl = fullWordRef.current;
    if (!pnilEl || !fullEl) return { specs: [], skipped: [...ALL_TARGET_IDS] };

    const pnilRect = pnilEl.getBoundingClientRect();
    const fullRect = fullEl.getBoundingClientRect();
    const preloaderStyle = getComputedStyle(pnilEl);
    const startFs = parseFloat(preloaderStyle.fontSize) || 64;
    const tVars = themeRef.current.vars;

    const specs: FlightSpec[] = [];
    const skipped: MorphTargetId[] = [];

    const pushSpec = (
      id: MorphTargetId,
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
      if (!target) {
        skipped.push(id);
        return;
      }
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        skipped.push(id);
        return;
      }
      // If a target sits completely outside the viewport bounds, skip flying and reveal it directly
      if (r.bottom < -60 || r.top > window.innerHeight + 260) {
        skipped.push(id);
        return;
      }
      const cs = getComputedStyle(target);
      const endFontSize = parseFloat(cs.fontSize) || startFs * 0.6;
      const resolvedEndColor = isTransparentColor(cs.color) ? startColor : cs.color;
      const endLetterSpacingPx = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) || 0;
      const rawLineHeight = parseFloat(cs.lineHeight);
      const endLineHeightRatio =
        Number.isFinite(rawLineHeight) && endFontSize > 0
          ? rawLineHeight / endFontSize
          : 1;

      // Render large targets at exact endFontSize so GPU scaling settles at scale(1) with identical glyph hinting.
      // For tiny targets (like contact sw@pnil.me), rasterize at startFontSize and GPU-downscale crisply.
      const renderFontSize = endFontSize >= startFs * 0.45 ? endFontSize : startFs;

      specs.push({
        id,
        selector,
        text,
        startX: originRect.left + originRect.width / 2,
        startY: originRect.top + originRect.height / 2,
        startFontSize: startFs,
        endX: r.left + r.width / 2,
        endY: r.top + r.height / 2,
        endFontSize,
        endFontFamily: cs.fontFamily,
        endFontWeight: cs.fontWeight,
        endFontStyle: cs.fontStyle,
        endTextTransform: cs.textTransform,
        endLetterSpacingPx,
        endLineHeightRatio,
        endColor: resolvedEndColor,
        startColor,
        curveX,
        curveY,
        delay,
        duration,
        strokeColor,
        renderFontSize,
      });
    };

    // 1. pnil -> me: Swa[pnil] (lands at splitP = 0.70)
    pushSpec(
      'name',
      '[data-morph-target="name-pnil"]',
      'pnil',
      pnilRect,
      -55,
      -70,
      0.0,
      0.7,
      tVars['--preloader-accent'] || '#f29945',
      tVars['--solar'] || '#f29945'
    );

    // 2. pnil.me -> contact: sw@[pnil.me] (lands at splitP = 0.82)
    pushSpec(
      'email',
      '[data-morph-target="email-pnilme"]',
      'pnil.me',
      fullRect,
      65,
      48,
      0.08,
      0.74,
      tVars['--preloader-ink'] || '#f4ece4',
      tVars['--solar-light'] || '#f8c47b'
    );

    // 3. pnil -> suwu[pnil] (lands at splitP = 0.88 — leaves ~146ms settle margin before unmount)
    pushSpec(
      'handle',
      '[data-morph-target="handle-pnil"]',
      'pnil',
      pnilRect,
      -90,
      78,
      0.14,
      0.74,
      tVars['--preloader-accent-2'] || '#eb93ba',
      tVars['--orchid-soft'] || '#eb93ba'
    );

    return { specs, skipped };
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
    flightsRef.current = [];
    landedFrameRef.current = {};
    tickCountRef.current = 0;
    resyncedRef.current = false;
    onIntroProgressRef.current(0);

    const loadMs = prefersReduced ? REDUCED_HOLD_MS : LOAD_DURATION_MS;
    const splitMs = prefersReduced ? REDUCED_FADE_MS : MORPH_DURATION_MS;

    let disposed = false;
    let rafId = 0;
    let phaseSwitched = false;
    const startTime = performance.now();

    const markLanded = (id: MorphTargetId) => {
      if (landedFrameRef.current[id] !== undefined) return;
      landedFrameRef.current[id] = tickCountRef.current;
      onMorphTargetLandRef.current?.(id);
    };

    const remeasureActiveRects = () => {
      if (disposed || !phaseSwitched || prefersReduced) return;
      const current = flightsRef.current;
      if (!current.length) return;
      let changed = false;
      const next = current.map((spec) => {
        const el = document.querySelector(spec.selector) as HTMLElement | null;
        if (!el) return spec;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return spec;
        const endX = r.left + r.width / 2;
        const endY = r.top + r.height / 2;
        const cs = getComputedStyle(el);
        const endFontSize = parseFloat(cs.fontSize) || spec.endFontSize;
        if (
          Math.abs(endX - spec.endX) > 0.25 ||
          Math.abs(endY - spec.endY) > 0.25 ||
          Math.abs(endFontSize - spec.endFontSize) > 0.25
        ) {
          changed = true;
          const endLetterSpacingPx =
            cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) || 0;
          const rawLineHeight = parseFloat(cs.lineHeight);
          const endLineHeightRatio =
            Number.isFinite(rawLineHeight) && endFontSize > 0
              ? rawLineHeight / endFontSize
              : spec.endLineHeightRatio;
          const renderFontSize =
            endFontSize >= spec.startFontSize * 0.45 ? endFontSize : spec.startFontSize;
          return {
            ...spec,
            endX,
            endY,
            endFontSize,
            endLetterSpacingPx,
            endLineHeightRatio,
            renderFontSize,
          };
        }
        return spec;
      });
      if (changed) {
        flightsRef.current = next;
        setFlights(next);
      }
    };

    const remeasureIfActive = () => {
      if (!disposed && phaseSwitched && !prefersReduced) {
        remeasureActiveRects();
      }
    };

    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(remeasureIfActive).catch(() => {});
    }
    window.addEventListener('resize', remeasureIfActive, { passive: true });

    const finishAfterPaintHold = (framesLeft: number) => {
      if (disposed) return;
      tickCountRef.current += 1;
      if (framesLeft > 0) {
        rafId = requestAnimationFrame(() => finishAfterPaintHold(framesLeft - 1));
      } else {
        onIntroProgressRef.current(1);
        onPhaseChangeRef.current('done');
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      tickCountRef.current += 1;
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
        if (prefersReduced) {
          for (const id of ALL_TARGET_IDS) markLanded(id);
        } else {
          const { specs, skipped } = measureFlights();
          flightsRef.current = specs;
          setFlights(specs);
          for (const id of skipped) markLanded(id);
        }
        setPhase('splitting');
        onPhaseChangeRef.current('splitting');
      }

      const splitElapsed = elapsed - loadMs;
      const splitRaw = Math.min(1, splitElapsed / splitMs);
      const splitEased = prefersReduced ? splitRaw : easeOutExpo(splitRaw);

      if (!prefersReduced) {
        // Re-sync live DOM rects once mid-flight so late font metrics never cause a landing jump
        if (!resyncedRef.current && splitRaw >= 0.45) {
          resyncedRef.current = true;
          remeasureActiveRects();
        }
        // Reveal each real DOM target at full opacity: 1 slightly BEFORE its clone starts fading out
        for (const f of flightsRef.current) {
          const localRaw = (splitRaw - f.delay) / f.duration;
          if (localRaw >= 0.82) {
            markLanded(f.id);
          }
        }
      }

      setSplitP(splitRaw);
      const canvasProgress = prefersReduced
        ? splitRaw
        : Math.min(1, 0.08 + splitEased * 0.92);
      onIntroProgressRef.current(canvasProgress);

      if (splitRaw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        // Guarantee all targets are revealed before releasing the preloader layer,
        // and hold for 2 animation frames so React commit + paint have completed atomically.
        for (const id of ALL_TARGET_IDS) markLanded(id);
        rafId = requestAnimationFrame(() => finishAfterPaintHold(2));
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
  const shutterStyle = (which: 'top' | 'bottom'): CSSProperties => {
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
              clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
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
          opacity:
            isSplitting && flights.length > 0 && !reducedMode
              ? 0
              : isSplitting
              ? Math.max(0, 1 - splitP * 2.5)
              : 1,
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

      {/* Live SVG guide ribbons + GPU-composited flying clones */}
      {isSplitting && !reducedMode && flights.length > 0 && (
        <div className="preloader-morph-layer" aria-hidden="true">
          <svg
            className="preloader-morph-trails"
            viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
            preserveAspectRatio="none"
          >
            {flights.map((f) => {
              const localRaw = (splitP - f.delay) / f.duration;
              const local = clamp01(localRaw);
              const ctrlX = (f.startX + f.endX) * 0.5 + f.curveX;
              const ctrlY = (f.startY + f.endY) * 0.5 + f.curveY;
              const trailOpacity =
                local <= 0
                  ? 0
                  : local < 0.7
                  ? Math.sin((local / 0.7) * Math.PI) * 0.55
                  : Math.max(0, (1 - local) * 1.4);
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
            const local = clamp01(localRaw);
            const e = easeInOutCubic(local);
            const ctrlX = (f.startX + f.endX) * 0.5 + f.curveX;
            const ctrlY = (f.startY + f.endY) * 0.5 + f.curveY;
            const x = quadBezier(f.startX, ctrlX, f.endX, e);
            const y = quadBezier(f.startY, ctrlY, f.endY, e);

            // Animate purely via GPU transform scale relative to renderFontSize (zero subpixel hinting snap)
            const visualFs = f.startFontSize + (f.endFontSize - f.startFontSize) * e;
            const baseScale = visualFs / Math.max(f.renderFontSize, 1);
            const arcPop = 1 + Math.sin(e * Math.PI) * 0.05;
            const finalScale = local >= 1 ? f.endFontSize / Math.max(f.renderFontSize, 1) : baseScale * arcPop;

            // Keep letter-spacing proportional to renderFontSize so landing matches target DOM 1:1
            const scaledLetterSpacingPx =
              f.endFontSize > 0
                ? (f.endLetterSpacingPx / f.endFontSize) * f.renderFontSize
                : 0;

            // Smooth color transition without a hard snap mid-flight
            const colorT = clamp01(e / 0.58);
            const startPct = Math.round((1 - colorT) * 100);
            const blendedColor =
              colorT >= 1
                ? f.endColor
                : colorT <= 0
                ? f.startColor
                : `color-mix(in srgb, ${f.startColor} ${startPct}%, ${f.endColor})`;

            // Mid-flight glow fades cleanly to zero before handoff
            const glowAlpha = local >= 0.85 ? 0 : Math.sin((local / 0.85) * Math.PI) * 0.6;

            // Clean quick peel-in for staggered clones
            const entryFade =
              f.id === 'name' ? 1 : clamp01((localRaw + 0.04) / 0.14);

            // Atomic handoff: clone NEVER fades until underlying DOM target has been
            // flipped to opacity: 1 AND painted for >= 2 animation frames.
            const landedFrame = landedFrameRef.current[f.id];
            const targetPainted =
              landedFrame !== undefined && tickCountRef.current >= landedFrame + 2;

            let exitFade = 1;
            if (targetPainted && localRaw >= 0.92) {
              exitFade = 1 - clamp01((localRaw - 0.92) / 0.08);
            }
            const cloneOpacity = entryFade * exitFade;

            return (
              <span
                key={`clone-${f.id}`}
                className={`preloader-morph-clone preloader-morph-clone--${f.id}`}
                style={{
                  fontSize: `${f.renderFontSize}px`,
                  lineHeight: f.endLineHeightRatio,
                  fontFamily: f.endFontFamily,
                  fontWeight: f.endFontWeight,
                  fontStyle: f.endFontStyle,
                  textTransform: f.endTextTransform as CSSProperties['textTransform'],
                  letterSpacing: `${scaledLetterSpacingPx}px`,
                  color: blendedColor,
                  opacity: cloneOpacity,
                  textShadow:
                    glowAlpha > 0.04
                      ? `0 0 ${Math.round(28 * glowAlpha)}px ${f.strokeColor}`
                      : 'none',
                  transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${finalScale})`,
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

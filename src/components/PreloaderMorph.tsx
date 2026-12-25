import { useEffect, useRef, useState } from 'react';
import './PreloaderMorph.css';

interface PreloaderMorphProps {
  runKey: number;
  onPhaseChange: (phase: 'loading' | 'splitting' | 'done') => void;
  onIntroProgress: (p: number) => void;
}

const LOAD_DURATION_MS = 2350;
const SPLIT_DURATION_MS = 780;
const REDUCED_HOLD_MS = 2000;
const REDUCED_FADE_MS = 380;

function easeLoadProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Cinematic curve with a tiny tension breath around 70%, then crisp lock to 100
  if (t < 0.72) {
    const n = t / 0.72;
    return 0.76 * (1 - Math.pow(1 - n, 2.2));
  }
  const n = (t - 0.72) / 0.28;
  return 0.76 + 0.24 * (n * n * (3 - 2 * n));
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

export function PreloaderMorph({
  runKey,
  onPhaseChange,
  onIntroProgress,
}: PreloaderMorphProps) {
  const [phase, setPhase] = useState<'loading' | 'splitting'>('loading');
  const [charge, setCharge] = useState(0);
  const [splitP, setSplitP] = useState(0);
  const [reducedMode, setReducedMode] = useState(false);

  const onPhaseChangeRef = useRef(onPhaseChange);
  const onIntroProgressRef = useRef(onIntroProgress);
  onPhaseChangeRef.current = onPhaseChange;
  onIntroProgressRef.current = onIntroProgress;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMode(prefersReduced);
    setPhase('loading');
    setCharge(0);
    setSplitP(0);
    onIntroProgressRef.current(0);

    const loadMs = prefersReduced ? REDUCED_HOLD_MS : LOAD_DURATION_MS;
    const splitMs = prefersReduced ? REDUCED_FADE_MS : SPLIT_DURATION_MS;

    let rafId = 0;
    let phaseSwitched = false;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;

      if (elapsed < loadMs) {
        const raw = Math.min(1, elapsed / loadMs);
        const eased = prefersReduced ? raw : easeLoadProgress(raw);
        setCharge(eased);
        // Subtle early shader awakening near the tail of loading
        if (eased > 0.85 && !prefersReduced) {
          onIntroProgressRef.current(((eased - 0.85) / 0.15) * 0.08);
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (!phaseSwitched) {
        phaseSwitched = true;
        setCharge(1);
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
    return () => cancelAnimationFrame(rafId);
  }, [runKey]);

  const pct = Math.min(100, Math.round(charge * 100));
  const pctFormatted = String(pct).padStart(2, '0');
  const isSplitting = phase === 'splitting';
  const shutterMove = reducedMode ? 0 : easeInOutQuart(splitP) * 104;
  const stageOpacity = reducedMode && isSplitting ? 1 - splitP : 1;

  // Kinetic morph transforms during split phase
  const morphEased = easeOutExpo(splitP);
  const pnilStyle = isSplitting && !reducedMode
    ? {
        transform: `translate3d(${-morphEased * 58}px, ${morphEased * 10}px, 0) scale(${1 - morphEased * 0.08})`,
        opacity: Math.max(0, 1 - splitP * 1.45),
        filter: `blur(${splitP * 6}px)`,
      }
    : undefined;

  const meStyle = isSplitting && !reducedMode
    ? {
        color: '#f29945',
        transform: `translate3d(${-morphEased * 96}px, ${-morphEased * 62}px, 0) scale(${1 - morphEased * 0.24})`,
        opacity: Math.max(0, 1 - Math.max(0, (splitP - 0.18) / 0.82)),
        textShadow: '0 0 28px rgba(242, 153, 69, 0.65)',
      }
    : undefined;

  const slitOpacity = isSplitting ? Math.max(0, 1 - splitP * 2.2) : 1;
  const readoutOpacity = isSplitting ? Math.max(0, 1 - splitP * 3.0) : 1;
  const revealClip = `inset(0 ${(1 - charge) * 100}% 0 0)`;

  // Travelling Bayer halftone shimmer band sweeping cleanly across the wordmark
  const shimmerCenter = charge * 118 - 9;
  const shimmerMask = `linear-gradient(100deg, transparent ${shimmerCenter - 26}%, rgba(0,0,0,0.95) ${shimmerCenter - 4}%, rgba(0,0,0,1) ${shimmerCenter + 5}%, transparent ${shimmerCenter + 24}%)`;

  return (
    <div
      className={`preloader-stage${isSplitting ? ' preloader-stage--splitting' : ''}`}
      style={{ opacity: stageOpacity }}
      role="status"
      aria-live="polite"
      aria-label={`Loading pnil.me ${pctFormatted} percent`}
    >
      {/* Top Shutter — rises to uncover warm Solar Amber horizon */}
      <div
        className="preloader-shutter preloader-shutter--top"
        style={{ transform: `translate3d(0, ${-shutterMove}%, 0)` }}
        aria-hidden="true"
      >
        <span className="preloader-shutter-rim" />
      </div>

      {/* Bottom Shutter — drops to uncover Cosmic Obsidian nebula */}
      <div
        className="preloader-shutter preloader-shutter--bottom"
        style={{ transform: `translate3d(0, ${shutterMove}%, 0)` }}
        aria-hidden="true"
      >
        <span className="preloader-shutter-rim" />
      </div>

      {/* Exact 50% horizon slit charging left -> right */}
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

      {/* Center Wordmark with halftone Bayer shimmer sweep */}
      <div className="preloader-center" aria-hidden="true">
        <div className="preloader-wordmark-wrap">
          <div className="preloader-word-base" style={{ opacity: isSplitting ? 0 : 1 }}>
            <span>pnil.me</span>
          </div>

          <div
            className="preloader-word-fill"
            style={{ clipPath: isSplitting ? 'none' : revealClip }}
          >
            <span className="preloader-glyph-pnil" style={pnilStyle}>
              pnil
            </span>
            <span className="preloader-glyph-me" style={meStyle}>
              .me
            </span>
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

      {/* Tabular numeric charge readout */}
      <div className="preloader-readout" style={{ opacity: readoutOpacity }}>
        <span className="preloader-readout-label">horizon</span>
        <span className="tabular">{pctFormatted}</span>
      </div>

      {/* Subtle status footer */}
      <div className="preloader-status" style={{ opacity: readoutOpacity }}>
        <span className="preloader-status-dot" aria-hidden="true" />
        <span>{pct >= 100 ? 'ready' : 'splitting horizon'}</span>
      </div>
    </div>
  );
}

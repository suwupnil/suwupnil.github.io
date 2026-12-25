import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import {
  HERO_EXPO_EASE,
  HeroHandleBlock,
  HeroNameBlock,
  createJumpSocialsHandler,
  getHeroCompanionStyle,
  getMorphTargetStyle,
} from '../HeroPrimitives';
import { useHeroPointer } from '../useHeroPointer';
import type { RendererBackend, ThemeHeroProps } from '../types';
import { createSmudgeRenderer, type SmudgeRendererHandle } from './smudgeRenderer';
import './SmudgeHero.css';

const BACKEND_BADGE_LABEL: Record<RendererBackend, string> = {
  webgpu: 'WEBGPU',
  webgl2: 'WEBGL2',
  canvas2d: 'CANVAS2D',
};

export function SmudgeHero(props: ThemeHeroProps) {
  const {
    revealed,
    copiedEmail,
    onCopyEmail,
    onFlare,
    onUwuClick,
    onNavigateSection,
    rendererBackend,
    jaduMode,
    morphTargets,
  } = props;

  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const handleWrapRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SmudgeRendererHandle | null>(null);
  const pointerDownRef = useRef(false);
  const jaduRef = useRef(jaduMode);
  jaduRef.current = jaduMode;

  const [localBackend, setLocalBackend] = useState<RendererBackend>(rendererBackend);
  const [dragging, setDragging] = useState(false);

  const allLanded =
    morphTargets.namePnilVisible &&
    morphTargets.emailPnilmeVisible &&
    morphTargets.handlePnilVisible;
  const companionStyle = getHeroCompanionStyle(revealed, allLanded);

  // Zero-re-render smoothed pointer telemetry feeding both GPU advection & silkscreen fringe
  const pointerRef = useHeroPointer({
    containerRef: sectionRef,
    smoothing: 11,
    syncCssVars: true,
    onFrame: (p) => {
      const el = sectionRef.current;
      if (!el) return;
      // Subtle silkscreen right-edge misregistration reacts dynamically to pointer velocity
      // (strictly text-shadow offset — ZERO CSS transforms on morph target ancestors!)
      const sx = 2.2 + Math.max(-4.5, Math.min(4.5, p.vx * 1.15));
      const sy = 0 + Math.max(-2.6, Math.min(2.6, p.vy * 0.75));
      el.style.setProperty('--smudge-sx', `${sx.toFixed(2)}px`);
      el.style.setProperty('--smudge-sy', `${sy.toFixed(2)}px`);
    },
  });

  // Boot real-time WebGPU WGSL -> WebGL2 GLSL ES 3.00 -> Canvas2D engine
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = createSmudgeRenderer(host, {
      prefersReducedMotion,
      onBackendChange: (b) => setLocalBackend(b),
      getState: () => {
        const p = pointerRef.current;
        return {
          pointerX: p.x,
          pointerY: p.y,
          pointerVx: p.vx,
          pointerVy: p.vy,
          pointerSpeed: p.speed,
          pointerActive: p.active,
          pointerDown: pointerDownRef.current,
          jaduMode: jaduRef.current,
        };
      },
    });
    rendererRef.current = renderer;

    // Dynamically anchor the 3 molten ink ribbons flush beneath `suwupnil`'s bottom-right strokes
    const measureAnchor = () => {
      const sec = sectionRef.current;
      const wrap = handleWrapRef.current;
      if (!sec || !wrap) return;
      const sr = sec.getBoundingClientRect();
      const target = wrap.querySelector('.hero-smudge-handle') ?? wrap;
      const tr = target.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0 || tr.width <= 0) return;

      // Center of the molten eruption sits right below `p`/`n`/`i` strokes
      const ax = (tr.left + tr.width * 0.72 - sr.left) / sr.width;
      const ay = (tr.bottom - tr.height * 0.08 - sr.top) / sr.height;
      const hw = tr.width / sr.width;
      const hh = tr.height / sr.height;
      renderer.setAnchor(ax, ay, hw, hh);
    };

    measureAnchor();
    const ro = new ResizeObserver(measureAnchor);
    if (sectionRef.current) ro.observe(sectionRef.current);
    if (handleWrapRef.current) ro.observe(handleWrapRef.current);

    // Re-measure cleanly after Archivo Black font finishes loading
    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureAnchor();
      });
    }

    return () => {
      cancelled = true;
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [pointerRef]);

  // Pointer press/drag & click shockwave handlers (never block mobile vertical scroll!)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const onDown = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
      pointerDownRef.current = true;
      if (e.pointerType === 'mouse') setDragging(true);
      // Fire tactile ink shockwave ripple on click outside buttons/links
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, a')) {
        rendererRef.current?.triggerClick(nx, ny, 0.92);
      } else {
        rendererRef.current?.triggerClick(nx, ny, 0.55);
      }
    };

    const onUp = () => {
      pointerDownRef.current = false;
      setDragging(false);
    };

    el.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleJumpSocials = createJumpSocialsHandler(onUwuClick, onNavigateSection);

  const handleBackendFlare = () => {
    rendererRef.current?.triggerFlare();
    onFlare();
  };

  const handleScrollWork = () => {
    if (onNavigateSection) {
      onNavigateSection('work');
      return;
    }
    const target = document.getElementById('work');
    if (target) {
      window.history.replaceState(window.history.state, '', '#work');
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: Math.round(window.innerHeight * 0.98), behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={sectionRef}
      id="top"
      className="hero-poster hero-theme--smudge"
      data-dragging={dragging ? 'true' : 'false'}
      aria-label="Swapnil — pnil.me"
    >
      <div ref={canvasHostRef} className="smudge-canvas-host" aria-hidden="true" />

      <div className="shell hero-smudge-stage">
        {/* Top editorial micro-annotations matching reference.png */}
        <motion.div
          className="hero-smudge-top"
          initial={{ opacity: 0 }}
          animate={{ opacity: revealed ? 1 : 0 }}
          transition={{ duration: 0.55, delay: 0.25, ease: HERO_EXPO_EASE }}
        >
          <div className="hero-smudge-kicker-col">
            <span>FILTER, SMUDGE</span>
            <span>&amp; COMPILE.</span>
          </div>
          <div className="hero-smudge-edition-col">
            <span>ARCHIVAL EDITION</span>
            <span>LIQUID · 02 / 10</span>
          </div>
        </motion.div>

        {/* Center monumental stacked wordmark — ZERO transforms on morph target ancestors */}
        <div className="hero-smudge-center">
          <HeroNameBlock
            revealed={revealed}
            morphTargets={morphTargets}
            className="hero-smudge-name"
          />
          <div ref={handleWrapRef} className="hero-smudge-sub">
            <HeroHandleBlock
              revealed={revealed}
              morphTargets={morphTargets}
              className="hero-smudge-handle"
              onClick={handleJumpSocials}
            />
          </div>
        </div>

        {/* Bottom brutalist printmaking layout (NO dark capsule bar!) */}
        <div
          className="hero-smudge-bottom"
          style={{
            opacity: allLanded ? 1 : revealed ? 1 : 0,
            transition: allLanded ? 'none' : 'opacity 420ms ease 180ms',
          }}
        >
          <div className="hero-smudge-left-col">
            <div className="hero-smudge-credits" aria-hidden="true">
              <span>FILTER GALLERY · HALFTONE</span>
              <span>PATTERN · GRAPHIC PEN</span>
              <span>SMUDGE · LIQUID · BLEND</span>
              <span>GRADIENT · {BACKEND_BADGE_LABEL[localBackend]} · MAPS</span>
            </div>

            <div className="hero-smudge-contact">
              <button
                type="button"
                className="hero-smudge-contact-btn"
                onClick={onCopyEmail}
                aria-label="Copy email address sw@pnil.me"
              >
                <span className="hero-smudge-contact-prefix" style={companionStyle}>
                  contact:
                </span>
                <span className="hero-smudge-contact-link-group">
                  <span className="hero-smudge-contact-sw" style={companionStyle}>
                    sw@
                  </span>
                  <span
                    className="hero-smudge-contact-domain"
                    data-morph-target="email-pnilme"
                    style={getMorphTargetStyle(morphTargets.emailPnilmeVisible)}
                  >
                    pnil.me
                  </span>
                </span>
              </button>

              <a
                href="mailto:sw@pnil.me"
                className="hero-smudge-contact-mailto"
                aria-label="Send email to sw@pnil.me"
                title="Open mail client"
              >
                <ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" />
              </a>

              <span
                className="hero-smudge-contact-copy"
                data-copied={copiedEmail ? 'true' : 'false'}
                aria-hidden="true"
              >
                {copiedEmail ? (
                  <Check size={12} strokeWidth={2.4} />
                ) : (
                  <Copy size={11} strokeWidth={2} />
                )}
              </span>
            </div>
          </div>

          <div className="hero-smudge-right-col">
            <AnimatePresence>
              {jaduMode && (
                <motion.span
                  className="hero-smudge-jadu"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.28, ease: HERO_EXPO_EASE }}
                >
                  <span className="hero-smudge-jadu-dot" aria-hidden="true" />
                  B · C · F · E
                </motion.span>
              )}
            </AnimatePresence>

            <button
              type="button"
              className="hero-smudge-backend-pill"
              onClick={handleBackendFlare}
              title={`Ink Smudge (/smudge) — ${BACKEND_BADGE_LABEL[localBackend]} shader pulse`}
              aria-label={`Active renderer: ${BACKEND_BADGE_LABEL[localBackend]}. Click to pulse ink shockwave.`}
            >
              {BACKEND_BADGE_LABEL[localBackend]}
            </button>

            <button
              type="button"
              className="hero-smudge-scroll-btn"
              onClick={handleScrollWork}
              aria-label="Scroll to work"
            >
              <span>SCROLL</span>
              <span className="hero-smudge-scroll-arrow" aria-hidden="true">
                <ArrowDown size={13} strokeWidth={2} />
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import {
  HERO_BACKEND_LABEL,
  HERO_EXPO_EASE,
  HeroHandleBlock,
  HeroNameBlock,
  createJumpSocialsHandler,
  getHeroCompanionStyle,
  getMorphTargetStyle,
} from '../HeroPrimitives';
import type { RendererBackend, ThemeHeroProps } from '../types';
import { useHeroPointer } from '../useHeroPointer';
import { CyanotypeController, type CyanotypeTickInfo } from './cyanotypeRenderer';
import './CyanotypeHero.css';

export function CyanotypeHero(props: ThemeHeroProps) {
  const {
    theme,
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
  const controllerRef = useRef<CyanotypeController | null>(null);
  const hoverInteractiveRef = useRef(false);
  const jaduRef = useRef(jaduMode);
  jaduRef.current = jaduMode;

  const coordPillRef = useRef<HTMLDivElement | null>(null);
  const coordXRef = useRef<HTMLSpanElement | null>(null);
  const coordYRef = useRef<HTMLSpanElement | null>(null);
  const crosshairXRef = useRef<HTMLDivElement | null>(null);
  const crosshairYRef = useRef<HTMLDivElement | null>(null);

  const [activeBackend, setActiveBackend] = useState<RendererBackend>(rendererBackend);

  const handleJumpSocials = createJumpSocialsHandler(onUwuClick, onNavigateSection);

  const allLanded =
    morphTargets.namePnilVisible &&
    morphTargets.emailPnilmeVisible &&
    morphTargets.handlePnilVisible;
  const companionStyle = getHeroCompanionStyle(revealed, allLanded);

  const handleScrollDown = () => {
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

  const handlePulse = (clientX?: number, clientY?: number) => {
    const el = sectionRef.current;
    let nx = 0.5;
    let ny = 0.48;
    if (el && clientX !== undefined && clientY !== undefined) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        nx = (clientX - r.left) / r.width;
        ny = (clientY - r.top) / r.height;
      }
    }
    controllerRef.current?.triggerStrobe(nx, ny);
    onFlare();
  };

  const handleSectionPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button')) return;
    handlePulse(e.clientX, e.clientY);
  };

  // Update drafting crosshair & mm coordinate readout at 60fps directly on DOM refs (0 React re-renders)
  const syncLoupeHud = (info: CyanotypeTickInfo) => {
    const pill = coordPillRef.current;
    const xEl = coordXRef.current;
    const yEl = coordYRef.current;
    const chX = crosshairXRef.current;
    const chY = crosshairYRef.current;

    if (!pill || !chX || !chY) return;

    if (info.isMobile || info.lensAlpha <= 0.01) {
      pill.style.opacity = '0';
      chX.style.opacity = '0';
      chY.style.opacity = '0';
      return;
    }

    const mmX = Math.round(info.lensX * 1000)
      .toString()
      .padStart(3, '0');
    const mmY = Math.round(info.lensY * 660)
      .toString()
      .padStart(3, '0');
    if (xEl) xEl.textContent = mmX;
    if (yEl) yEl.textContent = mmY;

    // Position pill cleanly beside circular loupe (auto-flip left near viewport edge)
    const offsetX = info.lensPxX > info.width - 210 ? -196 : 42;
    const clampedY = Math.max(76, Math.min(info.height - 64, info.lensPxY - 14));
    pill.style.transform = `translate3d(${Math.round(info.lensPxX + offsetX)}px, ${Math.round(clampedY)}px, 0)`;
    pill.style.opacity = info.lensAlpha.toFixed(3);

    chX.style.transform = `translate3d(0, ${Math.round(info.lensPxY)}px, 0)`;
    chX.style.opacity = (info.lensAlpha * 0.85).toFixed(3);
    chY.style.transform = `translate3d(${Math.round(info.lensPxX)}px, 0, 0)`;
    chY.style.opacity = (info.lensAlpha * 0.85).toFixed(3);
  };

  useHeroPointer({
    containerRef: sectionRef,
    smoothing: 14,
    syncCssVars: false,
    onFrame: (state) => {
      controllerRef.current?.updateInput({
        ptrX: state.x,
        ptrY: state.y,
        ptrActive: state.active,
        ptrSpeed: state.speed,
        hoveringInteractive: hoverInteractiveRef.current,
        jaduActive: jaduRef.current,
      });
    },
  });

  // Mount WebGPU -> WebGL2 -> Canvas2D shader controller
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const ctrl = new CyanotypeController(host, {
      onBackendChange: (backend) => setActiveBackend(backend),
      onTick: syncLoupeHud,
    });
    controllerRef.current = ctrl;

    const onOver = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      hoverInteractiveRef.current = Boolean(target?.closest('a, button, header'));
    };

    window.addEventListener('pointerover', onOver, { passive: true });

    return () => {
      window.removeEventListener('pointerover', onOver);
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Trigger brief enlarger strobe when jadu easter egg activates
  useEffect(() => {
    if (jaduMode) {
      controllerRef.current?.triggerStrobe(0.5, 0.48);
    }
  }, [jaduMode]);

  const backendText = HERO_BACKEND_LABEL[activeBackend].toUpperCase();

  return (
    <section
      ref={sectionRef}
      id="top"
      className="hero-poster hero-theme--cyanotype"
      aria-label="Swapnil — pnil.me"
      onPointerDown={handleSectionPointerDown}
    >
      {/* Fullscreen WebGPU (WGSL) / WebGL2 / Canvas2D Shader Layer */}
      <div ref={canvasHostRef} className="cyanotype-canvas-host" aria-hidden="true" />

      {/* Optical Drafting Crosshair & Coordinate Readout (GPU loupe renders directly in shader) */}
      <div className="cyanotype-loupe-hud" aria-hidden="true">
        <div ref={crosshairXRef} className="cyanotype-crosshair-x" />
        <div ref={crosshairYRef} className="cyanotype-crosshair-y" />
        <div ref={coordPillRef} className="cyanotype-coord-pill">
          <strong>
            <span>x:</span> <span ref={coordXRef}>492</span>
          </strong>
          <strong>
            <span>y:</span> <span ref={coordYRef}>318</span> mm
          </strong>
        </div>
      </div>

      {/* Poster Foreground Layer */}
      <div className="shell hero-cyanotype-stage">
        <motion.div
          className="hero-cyanotype-top"
          initial={{ opacity: 0 }}
          animate={{ opacity: revealed ? 1 : 0 }}
          transition={{ duration: 0.55, delay: 0.3, ease: HERO_EXPO_EASE }}
        >
          <span>ARCHIVE PRINT · IX/X</span>
          <span>ANALOG GRAIN · RAW BINARIES</span>
        </motion.div>

        <div className="hero-cyanotype-center">
          <div className="hero-cyanotype-lockup">
            <HeroNameBlock
              revealed={revealed}
              morphTargets={morphTargets}
              className="hero-cyanotype-name"
            />
            <div className="hero-cyanotype-sub">
              <HeroHandleBlock
                revealed={revealed}
                morphTargets={morphTargets}
                className="hero-cyanotype-handle"
                onClick={handleJumpSocials}
              />
            </div>
          </div>
        </div>

        <div
          className="cyanotype-bottom-bar"
          style={{
            opacity: allLanded ? 1 : revealed ? 1 : 0,
            transition: allLanded ? 'none' : 'opacity 420ms ease 180ms',
          }}
        >
          <div className="hero-contact">
            <button
              type="button"
              className="hero-contact-btn"
              onClick={onCopyEmail}
              aria-label="Copy email address sw@pnil.me"
            >
              <span className="hero-contact-prefix" style={companionStyle}>
                contact:
              </span>
              <span className="hero-contact-addr">
                <span className="hero-contact-sw" style={companionStyle}>
                  sw@
                </span>
                <span
                  className="hero-contact-domain"
                  data-morph-target="email-pnilme"
                  style={getMorphTargetStyle(morphTargets.emailPnilmeVisible)}
                >
                  pnil.me
                </span>
              </span>
              <span className="hero-contact-status" aria-hidden="true">
                {copiedEmail ? (
                  <Check size={13} strokeWidth={2.5} />
                ) : (
                  <Copy size={12} strokeWidth={2} />
                )}
              </span>
            </button>

            <a
              href="mailto:sw@pnil.me"
              className="hero-contact-mailto"
              aria-label="Send email to sw@pnil.me"
              title="Open mail client"
            >
              <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>

          <div className="hero-telemetry">
            <AnimatePresence>
              {jaduMode && (
                <motion.span
                  className="hero-jadu-badge"
                  initial={{ opacity: 0, scale: 0.86 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.28, ease: HERO_EXPO_EASE }}
                >
                  <span className="hero-jadu-dot" aria-hidden="true" />
                  B · C · F · E
                </motion.span>
              )}
            </AnimatePresence>

            <button
              type="button"
              className="cyanotype-backend-pill"
              onClick={() => handlePulse()}
              title={`${theme.name} (/${theme.slug}) — click for UV enlarger strobe`}
              aria-label={`Renderer: ${backendText}. Click to trigger UV enlarger strobe pulse.`}
            >
              {backendText}
            </button>

            <button
              type="button"
              className="hero-scroll-cue"
              onClick={handleScrollDown}
              aria-label="Scroll to work"
            >
              <span>SCROLL</span>
              <ArrowDown size={13} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

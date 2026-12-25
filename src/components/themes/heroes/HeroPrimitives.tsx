import type { CSSProperties, MouseEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import type { MorphTargetVisibility, RendererBackend, SectionId, ThemeHeroProps } from './types';

export const HERO_EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const HERO_BACKEND_LABEL: Record<RendererBackend, string> = {
  webgpu: 'WebGPU',
  webgl2: 'WebGL2',
  canvas2d: 'Canvas2D',
};

export function getHeroCompanionStyle(revealed: boolean, allLanded: boolean): CSSProperties {
  return {
    opacity: allLanded ? 1 : revealed ? 1 : 0,
    transition: allLanded ? 'none' : 'opacity 420ms ease 180ms',
  };
}

/**
 * Atomic morph-target opacity style: stays visibility:visible so the GPU layer is
 * pre-warmed, and flips instantaneously from 0 -> 1 the exact commit its clone lands.
 */
export function getMorphTargetStyle(visible: boolean): CSSProperties {
  return {
    opacity: visible ? 1 : 0,
  };
}

interface HeroNameBlockProps {
  revealed: boolean;
  morphTargets: MorphTargetVisibility;
  className?: string;
}

export function HeroNameBlock({
  revealed,
  morphTargets,
  className = '',
}: HeroNameBlockProps) {
  const allLanded =
    morphTargets.namePnilVisible &&
    morphTargets.emailPnilmeVisible &&
    morphTargets.handlePnilVisible;
  const companionStyle = getHeroCompanionStyle(revealed, allLanded);

  return (
    <div className={`hero-word-top-row${className ? ` ${className}` : ''}`}>
      <span className="hero-morph-label" style={companionStyle}>
        me:
      </span>
      <h1 className="hero-name-solid">
        <span className="hero-name-swa" style={companionStyle}>
          Swa
        </span>
        <span
          className="hero-name-pnil"
          data-morph-target="name-pnil"
          style={getMorphTargetStyle(morphTargets.namePnilVisible)}
        >
          pnil
        </span>
      </h1>
    </div>
  );
}

interface HeroHandleBlockProps {
  revealed: boolean;
  morphTargets: MorphTargetVisibility;
  className?: string;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function HeroHandleBlock({
  revealed,
  morphTargets,
  className = '',
  onClick,
}: HeroHandleBlockProps) {
  const allLanded =
    morphTargets.namePnilVisible &&
    morphTargets.emailPnilmeVisible &&
    morphTargets.handlePnilVisible;
  const companionStyle = getHeroCompanionStyle(revealed, allLanded);

  return (
    <button
      type="button"
      className={`hero-handle-morph${className ? ` ${className}` : ''}`}
      onClick={onClick}
      aria-label="Jump to social handles (@suwupnil)"
      title="Jump to socials (uwu)"
    >
      <span className="hero-handle-prefix" style={companionStyle}>
        <span>s</span>
        <span className="hero-uwu-seg">uwu</span>
      </span>
      <span
        className="hero-handle-pnil"
        data-morph-target="handle-pnil"
        style={getMorphTargetStyle(morphTargets.handlePnilVisible)}
      >
        pnil
      </span>
    </button>
  );
}

export function HeroContactBar({
  theme,
  revealed,
  copiedEmail,
  onCopyEmail,
  onFlare,
  onNavigateSection,
  rendererBackend,
  jaduMode,
  morphTargets,
}: ThemeHeroProps) {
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

  return (
    <div
      className="hero-bottom-bar"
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
          className="hero-backend-chip"
          onClick={onFlare}
          title={`${theme.name} (/${theme.slug}) — pulse effect`}
          aria-label={`Active design: ${theme.name}. Renderer: ${HERO_BACKEND_LABEL[rendererBackend]}.`}
        >
          <span className="hero-backend-dot" aria-hidden="true" />
          <span>/{theme.slug}</span>
          {theme.id === 'horizon' && (
            <span className="hero-backend-sep">· {HERO_BACKEND_LABEL[rendererBackend]}</span>
          )}
        </button>

        <button
          type="button"
          className="hero-scroll-cue"
          onClick={handleScrollDown}
          aria-label="Scroll to work"
        >
          <span>Scroll</span>
          <span className="hero-scroll-line" aria-hidden="true">
            <ArrowDown size={13} strokeWidth={1.9} className="hero-scroll-arrow" />
          </span>
        </button>
      </div>
    </div>
  );
}

export function createJumpSocialsHandler(
  onUwuClick?: (x: number, y: number) => void,
  onNavigateSection?: (id: SectionId) => void
) {
  return (e: MouseEvent<HTMLButtonElement>) => {
    onUwuClick?.(e.clientX, e.clientY);
    if (onNavigateSection) {
      onNavigateSection('socials');
      return;
    }
    const target = document.getElementById('socials');
    if (target) {
      window.history.replaceState(window.history.state, '', '#socials');
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
}

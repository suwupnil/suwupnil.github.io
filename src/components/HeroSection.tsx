import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import type { ThemeConfig } from '../data/themes';
import './HeroSection.css';

interface HeroSectionProps {
  theme: ThemeConfig;
  introPhase: 'loading' | 'splitting' | 'done';
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onFlare: () => void;
  onUwuClick?: (x: number, y: number) => void;
  rendererBackend: 'webgpu' | 'webgl2' | 'canvas2d';
  jaduMode: boolean;
}

const BACKEND_LABEL: Record<HeroSectionProps['rendererBackend'], string> = {
  webgpu: 'WebGPU',
  webgl2: 'WebGL2',
  canvas2d: 'Canvas2D',
};

const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HeroSection({
  theme,
  introPhase,
  copiedEmail,
  onCopyEmail,
  onFlare,
  onUwuClick,
  rendererBackend,
  jaduMode,
}: HeroSectionProps) {
  const revealed = introPhase !== 'loading';
  const landed = introPhase === 'done';

  const handleScrollDown = () => {
    window.scrollTo({
      top: Math.round(window.innerHeight * 0.98),
      behavior: 'smooth',
    });
  };

  const handleJumpSocials = (e: React.MouseEvent<HTMLButtonElement>) => {
    onUwuClick?.(e.clientX, e.clientY);
    document.getElementById('socials')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Shared morph target helpers: NEVER apply y-transform to these parents so
  // PreloaderMorph measures pixel-exact resting bounding boxes!
  const targetOpacity = landed ? 1 : 0;
  const companionStyle: React.CSSProperties = {
    opacity: landed ? 1 : revealed ? 1 : 0,
    transition: landed ? 'opacity 180ms ease' : 'opacity 460ms ease 260ms',
  };

  const contactBar = (
    <div
      className="hero-bottom-bar"
      style={{
        opacity: landed ? 1 : revealed ? 1 : 0,
        transition: landed ? 'opacity 180ms ease' : 'opacity 420ms ease 180ms',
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
              style={{ opacity: targetOpacity }}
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
              transition={{ duration: 0.28, ease: EXPO_EASE }}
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
          aria-label={`Active design: ${theme.name}. Renderer: ${BACKEND_LABEL[rendererBackend]}.`}
        >
          <span className="hero-backend-dot" aria-hidden="true" />
          <span>/{theme.slug}</span>
          {theme.id === 'horizon' && (
            <span className="hero-backend-sep">· {BACKEND_LABEL[rendererBackend]}</span>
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

  // Reusable morphed display name: me: Swa[pnil]
  const nameBlock = (extraClass = '') => (
    <div className={`hero-word-top-row ${extraClass}`}>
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
          style={{ opacity: targetOpacity }}
        >
          pnil
        </span>
      </h1>
    </div>
  );

  // Reusable morphed handle anchor: s[uwu][pnil]
  const handleBlock = (extraClass = '') => (
    <button
      type="button"
      className={`hero-handle-morph ${extraClass}`}
      onClick={handleJumpSocials}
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
        style={{ opacity: targetOpacity, visibility: landed ? 'visible' : 'hidden' }}
      >
        pnil
      </span>
    </button>
  );

  // ── 1. Classic Split-Horizon Solar Amber / Cosmic Obsidian (original pin 1049338781949120927)
  if (theme.id === 'horizon') {
    return (
      <section id="top" className="hero-poster hero-theme--horizon" aria-label="Swapnil — pnil.me">
        <div className="shell hero-upper">
          <motion.div
            className="hero-manifesto-wrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: EXPO_EASE }}
          >
            <p className="hero-manifesto">
              <span className="hero-manifesto-line">{theme.manifesto[0]}</span>
              <span className="hero-manifesto-line">{theme.manifesto[1]}</span>
            </p>
          </motion.div>

          {nameBlock()}
        </div>

        <div className="shell hero-lower">
          <div className="hero-word-bottom-row">
            {handleBlock('hero-name-halftone halftone-word')}
          </div>
          {contactBar}
        </div>
      </section>
    );
  }

  // ── 2. SMUDGE — Archival paper, stacked black type melting into molten ink trail
  if (theme.id === 'smudge') {
    return (
      <section id="top" className="hero-poster hero-theme--smudge" aria-label="Swapnil — pnil.me">
        <div className="shell hero-smudge-stage">
          <motion.div
            className="hero-smudge-kicker"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.55, delay: 0.35 }}
          >
            <span>{theme.manifesto[0]}</span>
            <span>{theme.manifesto[1]}</span>
          </motion.div>

          <div className="hero-smudge-center">
            {nameBlock('hero-smudge-name')}
            <div className="hero-smudge-sub">
              {handleBlock('hero-smudge-handle')}
            </div>
          </div>

          <div className="hero-smudge-meta">
            <span>FILTER GALLERY · HALFTONE</span>
            <span>SMUDGE · LIQUIFY · GRADIENT</span>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 3. SPECIMEN — Acid Y2K Rose Entomology Blueprint
  if (theme.id === 'specimen') {
    return (
      <section id="top" className="hero-poster hero-theme--specimen" aria-label="Swapnil — pnil.me">
        <div className="shell hero-specimen-stage">
          <div className="hero-specimen-top">
            {nameBlock('hero-specimen-name')}
            <motion.p
              className="hero-specimen-copy"
              initial={{ opacity: 0 }}
              animate={{ opacity: revealed ? 1 : 0 }}
              transition={{ duration: 0.6, delay: 0.45 }}
            >
              <em>suwupnil</em> is an independent systems specimen focused on Blood rewrites,
              GPU shaders, MCP agents, and DaVinci Resolve storytelling.
            </motion.p>
            <div className="hero-specimen-handle-row">
              {handleBlock('hero-specimen-handle')}
            </div>
          </div>
          {contactBar}
        </div>
      </section>
    );
  }

  // ── 4. AFTERGLOW — Hot Magenta Psy-Tech Neon Flyer
  if (theme.id === 'afterglow') {
    return (
      <section id="top" className="hero-poster hero-theme--afterglow" aria-label="Swapnil — pnil.me">
        <div className="shell hero-afterglow-stage">
          <motion.div
            className="hero-afterglow-topbar"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            <span>ALWAYS SHIPPING</span>
            <span>PSY-TECH · PNIL.ME</span>
            <span>SUWUPNIL LIVE</span>
          </motion.div>

          <div className="hero-afterglow-center">
            {nameBlock('hero-afterglow-name')}
            <div className="hero-afterglow-hud">
              <div className="hero-afterglow-box">
                <span className="hero-afterglow-tag">HEADLINER · HANDLE</span>
                {handleBlock('hero-afterglow-handle')}
                <span className="hero-afterglow-sub">SYSTEMS · SHADERS · EDITING</span>
              </div>
              <div className="hero-afterglow-stub">
                <span>LIVE</span>
                <strong>24<br />07</strong>
                <span>IST</span>
              </div>
            </div>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 5. REQUIEM — Triple-Arch Cerulean Halftone Triptych
  if (theme.id === 'requiem') {
    return (
      <section id="top" className="hero-poster hero-theme--requiem" aria-label="Swapnil — pnil.me">
        <div className="shell hero-requiem-stage">
          <motion.div
            className="hero-requiem-corners"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            <span>{theme.manifesto[0]}</span>
            <span>{theme.manifesto[1]}</span>
          </motion.div>

          <div className="hero-requiem-center">
            {nameBlock('hero-requiem-name')}
            <div className="hero-requiem-handle-wrap">
              {handleBlock('hero-requiem-handle')}
            </div>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 6. ECLIPSE — Mythological Crimson Eclipse Celestial Atlas
  if (theme.id === 'eclipse') {
    return (
      <section id="top" className="hero-poster hero-theme--eclipse" aria-label="Swapnil — pnil.me">
        <div className="shell hero-eclipse-stage">
          <div className="hero-eclipse-center">
            <motion.span
              className="hero-eclipse-stanza hero-eclipse-stanza--l"
              initial={{ opacity: 0 }}
              animate={{ opacity: revealed ? 1 : 0 }}
              transition={{ duration: 0.65, delay: 0.45 }}
            >
              BETWEEN<br />WHAT<br />WAS<br />AND<br />WILL BE
            </motion.span>

            <div className="hero-eclipse-main">
              {nameBlock('hero-eclipse-name')}
              {handleBlock('hero-eclipse-handle')}
            </div>

            <motion.span
              className="hero-eclipse-stanza hero-eclipse-stanza--r"
              initial={{ opacity: 0 }}
              animate={{ opacity: revealed ? 1 : 0 }}
              transition={{ duration: 0.65, delay: 0.45 }}
            >
              SOME<br />CODE<br />MUST<br />STILL<br />SHIP
            </motion.span>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 7. SURGE — Swiss-Grid Optical Collage
  if (theme.id === 'surge') {
    return (
      <section id="top" className="hero-poster hero-theme--surge" aria-label="Swapnil — pnil.me">
        <div className="shell hero-surge-stage">
          <motion.div
            className="hero-surge-meta"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            <span>CREATIVE EXPLORATION<br />HAND-BUILT VISUALS</span>
            <span>@SUWUPNIL<br />STATIC SURGE · 21/24</span>
          </motion.div>

          <div className="hero-surge-center">
            {nameBlock('hero-surge-name')}
            <div className="hero-surge-subrow">
              {handleBlock('hero-surge-handle')}
              <span className="hero-surge-index">01 / 10</span>
            </div>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 8. VORTEX — Op-Art Hypnotic Spiral Tunnel
  if (theme.id === 'vortex') {
    return (
      <section id="top" className="hero-poster hero-theme--vortex" aria-label="Swapnil — pnil.me">
        <div className="shell hero-vortex-stage">
          <motion.p
            className="hero-vortex-kicker"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            {theme.manifesto[0]}
          </motion.p>

          <div className="hero-vortex-center">
            {nameBlock('hero-vortex-name')}
            <div className="hero-vortex-handle-wrap">
              {handleBlock('hero-vortex-handle')}
            </div>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 9. CYANOTYPE — Alt-Rock Xerox Cross Collage
  if (theme.id === 'cyanotype') {
    return (
      <section id="top" className="hero-poster hero-theme--cyanotype" aria-label="Swapnil — pnil.me">
        <div className="shell hero-cyanotype-stage">
          <motion.div
            className="hero-cyanotype-top"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            <span>ARCHIVE PRINT · PNIL.ME</span>
            <span>{theme.manifesto[1]}</span>
          </motion.div>

          <div className="hero-cyanotype-center">
            {nameBlock('hero-cyanotype-name')}
            <div className="hero-cyanotype-sub">
              {handleBlock('hero-cyanotype-handle')}
            </div>
          </div>

          {contactBar}
        </div>
      </section>
    );
  }

  // ── 10. FLARE — VHS Black & Upward Liquify Fire Plumes
  return (
    <section id="top" className="hero-poster hero-theme--flare" aria-label="Swapnil — pnil.me">
      <div className="shell hero-flare-stage">
        <div className="hero-flare-spacer" />

        <div className="hero-flare-center">
          {nameBlock('hero-flare-name')}
          <motion.p
            className="hero-flare-whisper"
            initial={{ opacity: 0 }}
            animate={{ opacity: revealed ? 1 : 0 }}
            transition={{ duration: 0.65, delay: 0.5 }}
          >
            {theme.manifesto[0]} {theme.manifesto[1]}
          </motion.p>
          <div className="hero-flare-handle-wrap">
            {handleBlock('hero-flare-handle')}
          </div>
        </div>

        {contactBar}
      </div>
    </section>
  );
}

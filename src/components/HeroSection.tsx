import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import './HeroSection.css';

interface HeroSectionProps {
  revealed: boolean;
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onFlare: () => void;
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
  revealed,
  copiedEmail,
  onCopyEmail,
  onFlare,
  rendererBackend,
  jaduMode,
}: HeroSectionProps) {
  const handleScrollDown = () => {
    window.scrollTo({
      top: Math.round(window.innerHeight * 0.98),
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="top"
      className="hero-poster"
      aria-label="Swapnil — pnil.me"
    >
      {/* Upper 50% — Solar Amber & Ringed Planet */}
      <div className="shell hero-upper">
        <motion.div
          className="hero-manifesto-wrap"
          initial={{ opacity: 0, y: -12 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: 0.72, delay: 0.16, ease: EXPO_EASE }}
        >
          <p className="hero-manifesto">
            <span className="hero-manifesto-line">Systems, shaders &amp; stories.</span>
            <span className="hero-manifesto-line">Built fast. Shipped clean.</span>
          </p>
        </motion.div>

        <div className="hero-word-top-row">
          <motion.span
            className="hero-morph-label"
            initial={{ opacity: 0, x: -16 }}
            animate={revealed ? { opacity: 0.88, x: 0 } : { opacity: 0, x: -16 }}
            transition={{ duration: 0.65, delay: 0.12, ease: EXPO_EASE }}
          >
            me:
          </motion.span>
          <motion.h1
            className="hero-name-solid"
            initial={{ opacity: 0, y: 28 }}
            animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.78, delay: 0.04, ease: EXPO_EASE }}
          >
            Swapnil
          </motion.h1>
        </div>
      </div>

      {/* Lower 50% — Cosmic Obsidian & Halftone Orchid Nebula */}
      <div className="shell hero-lower">
        <motion.div
          className="hero-word-bottom-row"
          initial={{ opacity: 0, y: -22 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: -22 }}
          transition={{ duration: 0.85, delay: 0.14, ease: EXPO_EASE }}
          aria-hidden="true"
        >
          <span className="hero-name-halftone halftone-word">suwupnil</span>
        </motion.div>

        <motion.div
          className="hero-bottom-bar"
          initial={{ opacity: 0, y: 18 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
          transition={{ duration: 0.7, delay: 0.26, ease: EXPO_EASE }}
        >
          <div className="hero-contact">
            <button
              type="button"
              className="hero-contact-btn"
              onClick={onCopyEmail}
              aria-label="Copy email address sw@pnil.me"
            >
              <span className="hero-contact-prefix">contact:</span>
              <span className="hero-contact-addr">
                <span className="hero-contact-sw">sw@</span>
                <span className="hero-contact-domain">pnil.me</span>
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
              title="Pulse horizon flare"
              aria-label={`Live shader renderer: ${BACKEND_LABEL[rendererBackend]}. Click to pulse star flare.`}
            >
              <span className="hero-backend-dot" aria-hidden="true" />
              <span>{BACKEND_LABEL[rendererBackend]}</span>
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
        </motion.div>
      </div>
    </section>
  );
}

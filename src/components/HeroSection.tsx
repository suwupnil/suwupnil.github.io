import { motion } from 'framer-motion';
import type { ThemeConfig } from '../data/themes';
import {
  HERO_EXPO_EASE,
  HeroContactBar,
  HeroHandleBlock,
  HeroNameBlock,
  THEME_HEROES,
  createJumpSocialsHandler,
  type MorphTargetVisibility,
  type RendererBackend,
  type SectionId,
  type ThemeHeroProps,
} from './themes/heroes';
import './HeroSection.css';

interface HeroSectionProps {
  theme: ThemeConfig;
  introPhase: 'loading' | 'splitting' | 'done';
  morphTargets: MorphTargetVisibility;
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onFlare: () => void;
  onUwuClick?: (x: number, y: number) => void;
  onNavigateSection?: (id: SectionId) => void;
  rendererBackend: RendererBackend;
  jaduMode: boolean;
}

export function HeroSection({
  theme,
  introPhase,
  morphTargets,
  copiedEmail,
  onCopyEmail,
  onFlare,
  onUwuClick,
  onNavigateSection,
  rendererBackend,
  jaduMode,
}: HeroSectionProps) {
  const revealed = introPhase !== 'loading';

  const heroProps: ThemeHeroProps = {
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
  };

  // Delegate the three custom themes to their isolated hero modules
  if (theme.id !== 'horizon') {
    const ThemeHero = THEME_HEROES[theme.id];
    if (ThemeHero) {
      return <ThemeHero {...heroProps} />;
    }
  }

  const handleJumpSocials = createJumpSocialsHandler(onUwuClick, onNavigateSection);

  // ── 1. Classic Split-Horizon Solar Amber / Cosmic Obsidian (preserved identically)
  return (
    <section id="top" className="hero-poster hero-theme--horizon" aria-label="Swapnil — pnil.me">
      <div className="shell hero-upper">
        <motion.div
          className="hero-manifesto-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: revealed ? 1 : 0 }}
          transition={{ duration: 0.7, delay: 0.25, ease: HERO_EXPO_EASE }}
        >
          <p className="hero-manifesto">
            <span className="hero-manifesto-line">{theme.manifesto[0]}</span>
            <span className="hero-manifesto-line">{theme.manifesto[1]}</span>
          </p>
        </motion.div>

        <HeroNameBlock revealed={revealed} morphTargets={morphTargets} />
      </div>

      <div className="shell hero-lower">
        <div className="hero-word-bottom-row">
          <HeroHandleBlock
            revealed={revealed}
            morphTargets={morphTargets}
            className="hero-name-halftone halftone-word"
            onClick={handleJumpSocials}
          />
        </div>
        <HeroContactBar {...heroProps} />
      </div>
    </section>
  );
}

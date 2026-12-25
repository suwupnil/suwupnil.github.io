import { useEffect, useState } from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { ThemeConfig } from '../data/themes';
import './Header.css';

interface HeaderProps {
  visible: boolean;
  activeTheme: ThemeConfig;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  onReplayIntro: () => void;
  onNavigateSection?: (id: 'top' | 'work' | 'craft' | 'socials') => void;
}

export function Header({
  visible,
  activeTheme,
  sfxEnabled,
  onToggleSfx,
  onReplayIntro,
  onNavigateSection,
}: HeaderProps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const updateContrast = () => {
      setIsScrolled(window.scrollY > window.innerHeight * 0.42);
    };
    updateContrast();
    window.addEventListener('scroll', updateContrast, { passive: true });
    window.addEventListener('resize', updateContrast, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateContrast);
      window.removeEventListener('resize', updateContrast);
    };
  }, []);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId: 'top' | 'work' | 'craft' | 'socials'
  ) => {
    e.preventDefault();
    if (onNavigateSection) {
      onNavigateSection(sectionId);
      return;
    }
    const nextUrl =
      sectionId === 'top'
        ? `${window.location.pathname}${window.location.search}`
        : `#${sectionId}`;
    window.history.replaceState(window.history.state, '', nextUrl);
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const heroInkClass =
    activeTheme.headerOverHero === 'dark-ink'
      ? 'site-header--hero-dark-ink'
      : 'site-header--hero-light-ink';

  return (
    <header
      className={`site-header${visible ? ' site-header--visible' : ''} ${
        isScrolled ? 'site-header--scrolled' : heroInkClass
      }`}
      aria-label="Primary navigation"
    >
      <div className="shell site-header__inner">
        <a
          href="#top"
          onClick={(e) => handleNavClick(e, 'top')}
          className="site-header__brand"
          aria-label="pnil.me — scroll to top"
        >
          <span className="site-header__emblem" aria-hidden="true">
            <span
              className="site-header__emblem-half"
              style={{ backgroundColor: activeTheme.swatches[0] }}
            />
            <span
              className="site-header__emblem-half"
              style={{ backgroundColor: activeTheme.swatches[1] }}
            />
          </span>
          <span className="site-header__brand-text">pnil.me</span>
        </a>

        <nav className="site-header__nav" aria-label="Sections">
          <a
            href="#work"
            onClick={(e) => handleNavClick(e, 'work')}
            className="site-header__link"
          >
            Work
          </a>
          <a
            href="#craft"
            onClick={(e) => handleNavClick(e, 'craft')}
            className="site-header__link site-header__link--craft"
          >
            Craft
          </a>
          <a
            href="#socials"
            onClick={(e) => handleNavClick(e, 'socials')}
            className="site-header__link"
          >
            Socials
          </a>

          <div className="site-header__actions">
            <button
              type="button"
              className="site-header__icon-btn"
              onClick={onReplayIntro}
              aria-label="Replay pnil.me morph intro"
              title="Replay pnil.me morph intro"
            >
              <RotateCcw size={14} strokeWidth={2.1} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`site-header__icon-btn${
                sfxEnabled ? ' site-header__icon-btn--active' : ''
              }`}
              onClick={onToggleSfx}
              aria-label={sfxEnabled ? 'Mute audio cues' : 'Enable audio cues'}
              aria-pressed={sfxEnabled}
              title={sfxEnabled ? 'SFX on' : 'SFX off'}
            >
              {sfxEnabled ? (
                <Volume2 size={15} strokeWidth={2.1} aria-hidden="true" />
              ) : (
                <VolumeX size={15} strokeWidth={2.1} aria-hidden="true" />
              )}
              <span className="site-header__sfx-label">SFX</span>
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}

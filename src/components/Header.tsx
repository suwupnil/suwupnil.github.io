import { useEffect, useState } from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import './Header.css';

interface HeaderProps {
  visible: boolean;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  onReplayIntro: () => void;
  onCopyEmail: () => void;
}

export function Header({
  visible,
  sfxEnabled,
  onToggleSfx,
  onReplayIntro,
}: HeaderProps) {
  const [isDarkZone, setIsDarkZone] = useState(false);

  useEffect(() => {
    const updateContrast = () => {
      setIsDarkZone(window.scrollY > window.innerHeight * 0.42);
    };
    updateContrast();
    window.addEventListener('scroll', updateContrast, { passive: true });
    window.addEventListener('resize', updateContrast, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateContrast);
      window.removeEventListener('resize', updateContrast);
    };
  }, []);

  const handleScrollTop = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      className={`site-header${visible ? ' site-header--visible' : ''} ${
        isDarkZone ? 'site-header--dark' : 'site-header--solar'
      }`}
      aria-label="Primary navigation"
    >
      <div className="shell site-header__inner">
        <a
          href="#top"
          onClick={handleScrollTop}
          className="site-header__brand"
          aria-label="pnil.me — scroll to top"
        >
          <svg
            className="site-header__emblem"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <rect width="64" height="32" fill="#F29945" />
            <rect y="32" width="64" height="32" fill="#060307" />
            <circle cx="32" cy="32" r="14" fill="#090508" />
            <path d="M18 32a14 14 0 0 0 28 0H18Z" fill="#C95186" />
            <ellipse
              cx="32"
              cy="32"
              rx="25"
              ry="6"
              transform="rotate(-14 32 32)"
              stroke="#F4ECE4"
              strokeWidth="2.8"
            />
          </svg>
          <span className="site-header__brand-text">pnil.me</span>
        </a>

        <nav className="site-header__nav" aria-label="Sections">
          <a href="#work" className="site-header__link">
            Work
          </a>
          <a href="#craft" className="site-header__link site-header__link--craft">
            Craft
          </a>
          <a href="#socials" className="site-header__link">
            Socials
          </a>

          <div className="site-header__actions">
            <button
              type="button"
              className="site-header__icon-btn"
              onClick={onReplayIntro}
              aria-label="Replay intro"
              title="Replay intro"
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

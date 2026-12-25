import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Shuffle, X } from 'lucide-react';
import { THEMES, type ThemeConfig, type ThemeId } from '../data/themes';
import './ThemeDock.css';

interface ThemeDockProps {
  open: boolean;
  activeTheme: ThemeConfig;
  onClose: () => void;
  onSelectTheme: (id: ThemeId) => void;
  onShuffle: () => void;
}

export function ThemeDock({
  open,
  activeTheme,
  onClose,
  onSelectTheme,
  onShuffle,
}: ThemeDockProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-theme-toggle]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          className="theme-dock"
          role="dialog"
          aria-label="Choose front-page design"
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="theme-dock__head">
            <div>
              <h2 className="theme-dock__title">10 Front Pages</h2>
              <p className="theme-dock__sub">Random on load · or visit /slug directly</p>
            </div>
            <div className="theme-dock__head-actions">
              <button
                type="button"
                className="theme-dock__shuffle"
                onClick={() => {
                  onShuffle();
                  onClose();
                }}
              >
                <Shuffle size={13} strokeWidth={2} aria-hidden="true" />
                <span>Random</span>
              </button>
              <button
                type="button"
                className="theme-dock__close"
                onClick={onClose}
                aria-label="Close themes menu"
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="theme-dock__grid">
            {THEMES.map((t) => {
              const isActive = t.id === activeTheme.id;
              return (
                <a
                  key={t.id}
                  href={`/${t.slug}`}
                  className={`theme-dock__card${isActive ? ' theme-dock__card--active' : ''}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTheme(t.id);
                    onClose();
                  }}
                >
                  <span className="theme-dock__swatches" aria-hidden="true">
                    {t.swatches.map((hex, idx) => (
                      <span
                        key={idx}
                        className="theme-dock__swatch"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span className="theme-dock__info">
                    <span className="theme-dock__name">{t.name}</span>
                    <span className="theme-dock__slug">/{t.slug}</span>
                  </span>
                </a>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

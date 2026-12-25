import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Check } from 'lucide-react';
import { HeroArtwork } from './components/themes/HeroArtwork';
import { PreloaderMorph } from './components/PreloaderMorph';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import type { MorphTargetId, MorphTargetVisibility, SectionId } from './components/themes/heroes/types';
import { BloodRewrites } from './components/BloodRewrites';
import { SelectedProjects } from './components/SelectedProjects';
import { CreatorTimeline } from './components/CreatorTimeline';
import { SocialsUwu } from './components/SocialsUwu';
import { Footer } from './components/Footer';
import {
  THEME_MAP,
  applyThemeToDocument,
  getInitialTheme,
  resolveThemeFromPath,
  type ThemeConfig,
  type ThemeId,
} from './data/themes';
import { soundEngine } from './utils/sound';

type RendererBackend = 'webgpu' | 'webgl2' | 'canvas2d';
type ToastState = { id: number; message: string; tone: 'solar' | 'uwu' } | null;
type Sparkle = { id: number; x: number; y: number; dx: number; dy: number; rot: number; sz: number; color: string };

const EMAIL = 'sw@pnil.me';
const JADU_SEQUENCE = 'bcfe';
const HIDDEN_MORPH_TARGETS: MorphTargetVisibility = {
  namePnilVisible: false,
  emailPnilmeVisible: false,
  handlePnilVisible: false,
};
const VISIBLE_MORPH_TARGETS: MorphTargetVisibility = {
  namePnilVisible: true,
  emailPnilmeVisible: true,
  handlePnilVisible: true,
};

function normalizePathname(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

export default function App() {
  const [activeTheme, setActiveTheme] = useState<ThemeConfig>(() => getInitialTheme());
  const [introRunKey, setIntroRunKey] = useState(0);
  const [introPhase, setIntroPhase] = useState<'loading' | 'splitting' | 'done'>('loading');
  const [morphTargets, setMorphTargets] = useState<MorphTargetVisibility>(HIDDEN_MORPH_TARGETS);
  const [introProgress, setIntroProgress] = useState(0);
  const [rendererBackend, setRendererBackend] = useState<RendererBackend>('webgl2');
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [flarePulse, setFlarePulse] = useState(0);
  const [jaduMode, setJaduMode] = useState(false);
  const [sparkles, setSparkles] = useState<Sparkle[]>([]);

  const lenisRef = useRef<Lenis | null>(null);
  const lastPathnameRef = useRef<string>(
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/'
  );
  const toastTimerRef = useRef<number | null>(null);
  const keyBufferRef = useRef('');
  const sparkleIdRef = useRef(0);

  // Apply CSS custom properties, color-scheme, title, theme-color, and dynamic fonts
  useLayoutEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  const handleNavigateSection = useCallback((sectionId: SectionId) => {
    const nextUrl =
      sectionId === 'top'
        ? `${window.location.pathname}${window.location.search}`
        : `#${sectionId}`;
    window.history.replaceState(window.history.state, '', nextUrl);
    if (sectionId === 'top') {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(0, { duration: 1.0 });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const target = document.getElementById(sectionId);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { duration: 1.0 });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleMorphTargetLand = useCallback((id: MorphTargetId) => {
    setMorphTargets((prev) => {
      if (id === 'name' && !prev.namePnilVisible) return { ...prev, namePnilVisible: true };
      if (id === 'email' && !prev.emailPnilmeVisible) return { ...prev, emailPnilmeVisible: true };
      if (id === 'handle' && !prev.handlePnilVisible) return { ...prev, handlePnilVisible: true };
      return prev;
    });
  }, []);

  // Browser back/forward navigation across /<slug> directory routes (ignore hash-only changes!)
  useEffect(() => {
    const onPopState = () => {
      const nextPath = normalizePathname(window.location.pathname);
      if (nextPath === lastPathnameRef.current) {
        const hashId = window.location.hash.replace(/^#/, '');
        if (hashId === 'top') {
          lenisRef.current
            ? lenisRef.current.scrollTo(0, { duration: 0.9 })
            : window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (hashId) {
          const el = document.getElementById(hashId);
          if (el) {
            lenisRef.current
              ? lenisRef.current.scrollTo(el, { duration: 0.9 })
              : el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
        return;
      }
      lastPathnameRef.current = nextPath;
      const slug = resolveThemeFromPath(window.location.pathname);
      if (slug) {
        setActiveTheme(THEME_MAP[slug]);
      } else {
        setActiveTheme(THEME_MAP.horizon);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      lenisRef.current?.scrollTo(0, { immediate: true });
      setIntroProgress(0);
      setMorphTargets(HIDDEN_MORPH_TARGETS);
      setIntroPhase('loading');
      setIntroRunKey((k) => k + 1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = useCallback((message: string, tone: 'solar' | 'uwu' = 'solar') => {
    const id = Date.now();
    setToast({ id, message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2400);
  }, []);

  const spawnSparkles = useCallback(
    (x: number, y: number, count = 7, colorOverride?: string) => {
      const palette = [
        activeTheme.vars['--orchid-soft'] || '#eb93ba',
        activeTheme.vars['--solar-light'] || '#f8c47b',
        activeTheme.vars['--solar'] || '#f29945',
        activeTheme.vars['--ink-light'] || '#f4ece4',
      ];
      const batch: Sparkle[] = Array.from({ length: count }, (_, idx) => {
        const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.5;
        const dist = 36 + Math.random() * 68;
        return {
          id: ++sparkleIdRef.current,
          x,
          y,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 14,
          rot: (Math.random() - 0.5) * 140,
          sz: 10 + Math.random() * 12,
          color: colorOverride ?? palette[idx % palette.length],
        };
      });
      setSparkles((prev) => [...prev.slice(-24), ...batch]);
      window.setTimeout(() => {
        const ids = new Set(batch.map((b) => b.id));
        setSparkles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 950);
    },
    [activeTheme]
  );

  const handleSelectTheme = useCallback(
    (id: ThemeId) => {
      const next = THEME_MAP[id];
      if (!next) return;
      if (normalizePathname(window.location.pathname) !== `/${next.slug}`) {
        window.history.pushState({ theme: next.slug }, '', `/${next.slug}`);
        lastPathnameRef.current = `/${next.slug}`;
      }
      setActiveTheme(next);
      window.scrollTo({ top: 0, behavior: 'auto' });
      lenisRef.current?.scrollTo(0, { immediate: true });
      setIntroProgress(0);
      setMorphTargets(HIDDEN_MORPH_TARGETS);
      setIntroPhase('loading');
      setIntroRunKey((k) => k + 1);
      soundEngine.tick();
      showToast(`${next.name} · /${next.slug}`, 'solar');
    },
    [showToast]
  );

  const handleCopyEmail = useCallback(() => {
    navigator.clipboard?.writeText(EMAIL).catch(() => {});
    setCopiedEmail(true);
    soundEngine.copyDing();
    showToast(`copied ${EMAIL}`, 'solar');
    window.setTimeout(() => setCopiedEmail(false), 1800);
  }, [showToast]);

  const handleCopyHandle = useCallback(
    (handle: string, label: string) => {
      navigator.clipboard?.writeText(handle).catch(() => {});
      soundEngine.uwuPop();
      showToast(`copied ${label} ${handle} (uwu)`, 'uwu');
    },
    [showToast]
  );

  const handleToggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      if (next) soundEngine.morphChime();
      showToast(next ? 'audio cues on' : 'audio cues muted', 'solar');
      return next;
    });
  }, [showToast]);

  const handleReplayIntro = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    lenisRef.current?.scrollTo(0, { immediate: true });
    setIntroProgress(0);
    setMorphTargets(HIDDEN_MORPH_TARGETS);
    setIntroPhase('loading');
    setIntroRunKey((k) => k + 1);
    soundEngine.tick();
  }, []);

  const triggerFlare = useCallback(() => {
    setFlarePulse((p) => p + 1);
  }, []);

  const handlePlayJaduNote = useCallback(
    (note: 'B' | 'C' | 'F' | 'E') => {
      soundEngine.playJaduNote(note);
      triggerFlare();
      const nextBuf = (keyBufferRef.current + note.toLowerCase()).slice(-4);
      keyBufferRef.current = nextBuf;
      if (nextBuf === JADU_SEQUENCE) {
        keyBufferRef.current = '';
        setJaduMode(true);
        soundEngine.playJaduCombo();
        showToast('jadu uplink active — B · C · F · E', 'uwu');
        spawnSparkles(window.innerWidth * 0.5, window.innerHeight * 0.5, 14, '#f8c47b');
        window.setTimeout(() => setJaduMode(false), 6500);
      }
    },
    [showToast, spawnSparkles, triggerFlare]
  );

  // Smooth scrolling via Lenis (disabled when user prefers reduced motion)
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.6,
    });
    lenisRef.current = lenis;

    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Lock scroll during preloader + morph flight so FLIP coordinates stay exact
  useEffect(() => {
    const locked = introPhase !== 'done';
    document.body.style.overflow = locked ? 'hidden' : '';
    if (locked) {
      lenisRef.current?.stop();
    } else {
      lenisRef.current?.start();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [introPhase]);

  // Global keyboard easter egg: type "bcfe" anywhere for Call-Jadu uplink pulse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key.length !== 1 || !/[a-z]/.test(key)) return;
      if ('bcfe'.includes(key)) {
        const nextBuf = (keyBufferRef.current + key).slice(-4);
        keyBufferRef.current = nextBuf;
        if (nextBuf === JADU_SEQUENCE) {
          keyBufferRef.current = '';
          setJaduMode(true);
          soundEngine.playJaduCombo();
          triggerFlare();
          showToast('jadu uplink active — B · C · F · E', 'uwu');
          spawnSparkles(window.innerWidth * 0.5, window.innerHeight * 0.5, 14, '#f8c47b');
          window.setTimeout(() => setJaduMode(false), 6500);
        }
      } else {
        keyBufferRef.current = '';
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showToast, spawnSparkles, triggerFlare]);

  const revealed = introPhase !== 'loading';

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-root" data-theme={activeTheme.id} data-jadu={jaduMode ? 'on' : 'off'}>
        <HeroArtwork
          themeId={activeTheme.id}
          onBackendChange={setRendererBackend}
          flarePulse={flarePulse}
          introProgress={introProgress}
          revealed={revealed}
        />

        <Header
          visible={introPhase === 'done'}
          activeTheme={activeTheme}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          onReplayIntro={handleReplayIntro}
          onNavigateSection={handleNavigateSection}
        />

        <main className="main-stage">
          <HeroSection
            theme={activeTheme}
            introPhase={introPhase}
            morphTargets={morphTargets}
            copiedEmail={copiedEmail}
            onCopyEmail={handleCopyEmail}
            onFlare={triggerFlare}
            onUwuClick={(x, y) => {
              soundEngine.uwuPop();
              spawnSparkles(x, y, 8);
            }}
            onNavigateSection={handleNavigateSection}
            rendererBackend={rendererBackend}
            jaduMode={jaduMode}
          />
          <BloodRewrites onHoverTick={() => soundEngine.tick()} />
          <SelectedProjects
            onHoverTick={() => soundEngine.tick()}
            onPlayNote={handlePlayJaduNote}
          />
          <CreatorTimeline onHoverTick={() => soundEngine.tick()} />
          <SocialsUwu
            onCopyHandle={handleCopyHandle}
            onSparkle={spawnSparkles}
            onHoverTick={() => soundEngine.tick()}
          />
        </main>

        <Footer
          activeTheme={activeTheme}
          rendererBackend={rendererBackend}
          onReplayIntro={handleReplayIntro}
          onCopyEmail={handleCopyEmail}
          onSelectTheme={handleSelectTheme}
        />

        {introPhase !== 'done' && (
          <PreloaderMorph
            key={`${activeTheme.id}-${introRunKey}`}
            runKey={introRunKey}
            theme={activeTheme}
            onMorphTargetLand={handleMorphTargetLand}
            onPhaseChange={(phase) => {
              if (phase === 'done') {
                setMorphTargets(VISIBLE_MORPH_TARGETS);
              }
              setIntroPhase(phase);
              if (phase === 'splitting') {
                soundEngine.morphChime();
                triggerFlare();
              }
            }}
            onIntroProgress={setIntroProgress}
          />
        )}

        <div className="sparkle-burst-layer" aria-hidden="true">
          {sparkles.map((s) => (
            <svg
              key={s.id}
              viewBox="0 0 24 24"
              fill="currentColor"
              className="sparkle-particle"
              style={
                {
                  left: `${s.x}px`,
                  top: `${s.y}px`,
                  '--dx': `${s.dx}px`,
                  '--dy': `${s.dy}px`,
                  '--rot': `${s.rot}deg`,
                  '--sz': `${s.sz}px`,
                  '--color': s.color,
                } as React.CSSProperties
              }
            >
              <path d="M12 1.5l2.35 7.65L22 12l-7.65 2.85L12 22.5l-2.35-7.65L2 12l7.65-2.85L12 1.5z" />
            </svg>
          ))}
        </div>

        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              className={`copy-toast${toast.tone === 'uwu' ? ' copy-toast--uwu' : ''}`}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
              <span>{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

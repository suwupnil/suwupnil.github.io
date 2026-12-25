import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react';
import {
  HERO_BACKEND_LABEL,
  createJumpSocialsHandler,
  getHeroCompanionStyle,
  getMorphTargetStyle,
} from '../HeroPrimitives';
import { useHeroPointer } from '../useHeroPointer';
import type { ThemeHeroProps } from '../types';
import {
  BEETLE_ANCHORS,
  beetleLocalToPx,
  getBeetleMetrics,
  type SpecimenBackend,
} from './specimenShaders';
import {
  createSpecimenRenderer,
  type SpecimenRendererInstance,
} from './specimenRenderer';
import './SpecimenHero.css';

interface AnatomyCallout {
  id: number;
  key: keyof typeof BEETLE_ANCHORS;
  label: string;
  note: string;
  mobile: boolean;
}

const ANATOMY_CALLOUTS: AnatomyCallout[] = [
  { id: 1, key: 'ommatidia', label: 'Ommatidia', note: 'WGSL & GLSL shaders', mobile: true },
  { id: 2, key: 'vertex', label: 'Vertex', note: 'Blood rewrites · bld, bloodtree', mobile: true },
  { id: 3, key: 'antennae', label: 'Antennae', note: 'Discord MCP · sidnorez', mobile: false },
  { id: 4, key: 'pronotum', label: 'Pronotum', note: 'Security research · athena', mobile: false },
  { id: 5, key: 'mandibles', label: 'Mandibles', note: 'Audio & Web · Call-Jadu', mobile: false },
  { id: 6, key: 'elytra', label: 'Elytra', note: 'DaVinci Resolve · 120k+ subs', mobile: true },
];

const ZOOM_STEPS = [1.25, 1.55, 1.0] as const;

const SPECIMEN_FONT_ID = 'specimen-fraunces-variable';
const SPECIMEN_FONT_URL =
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,400;1,500;1,600;1,700&family=Fraunces:ital,opsz,SOFT,WONK,wght@0,9..144,0..100,0..1,600..900;1,9..144,0..100,0..1,600..900&display=swap';

interface ViewportSize {
  width: number;
  height: number;
}

export function SpecimenHero(props: ThemeHeroProps) {
  const {
    revealed,
    copiedEmail,
    onCopyEmail,
    onFlare,
    onUwuClick,
    onNavigateSection,
    jaduMode,
    morphTargets,
  } = props;

  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const dorsalRef = useRef<HTMLDivElement | null>(null);
  const reticleRef = useRef<HTMLDivElement | null>(null);

  const rendererRef = useRef<SpecimenRendererInstance | null>(null);
  const [activeBackend, setActiveBackend] = useState<SpecimenBackend>(props.rendererBackend);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [activeCallout, setActiveCallout] = useState<number>(0);
  const [uwuHovered, setUwuHovered] = useState(false);
  const [viewport, setViewport] = useState<ViewportSize>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [scrollNorm, setScrollNorm] = useState(0);

  // Refs read inside rAF (zero React re-renders during pointer/scroll frames)
  const zoomRef = useRef<number>(ZOOM_STEPS[0]);
  zoomRef.current = ZOOM_STEPS[zoomIndex];
  const hoveredCalloutRef = useRef<number>(0);
  hoveredCalloutRef.current = activeCallout;
  const scrollRef = useRef<number>(0);
  const dorsalRectRef = useRef({ x: 0.69, y: 0.30, w: 0.22, h: 0.24 });
  const sizeRef = useRef<ViewportSize>(viewport);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const reducedMotionRef = useRef(false);
  const isTouchActiveRef = useRef(false);
  const touchReleaseTimeRef = useRef(0);

  // Spring loupe physics state (tracks cursor with underdamped spring or parks on antenna)
  const loupePhysicsRef = useRef({
    x: 0.62,
    y: 0.67,
    vx: 0,
    vy: 0,
    r: 102,
    vr: 0,
    alpha: 0.96,
    initialized: false,
    autoParkActive: true,
    clickSnapAge: 10,
    clickSnapStrength: 0,
    clickX: 0.5,
    clickY: 0.68,
  });

  // Ensure Fraunces variable SOFT/WONK axes are loaded once
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(SPECIMEN_FONT_ID)) return;
    const link = document.createElement('link');
    link.id = SPECIMEN_FONT_ID;
    link.rel = 'stylesheet';
    link.href = SPECIMEN_FONT_URL;
    document.head.appendChild(link);
  }, []);

  // Track pointer + velocity + clicks smoothly with zero React re-renders
  const pointerRef = useHeroPointer({
    containerRef: sectionRef,
    smoothing: 14,
    syncCssVars: true,
  });

  // Measure section + dorsal plate rect for sub-pixel GPU alignment
  const measureLayout = useCallback(() => {
    const section = sectionRef.current;
    if (!section) return;
    const sr = section.getBoundingClientRect();
    if (sr.width <= 0 || sr.height <= 0) return;

    sizeRef.current = { width: sr.width, height: sr.height };
    setViewport((prev) =>
      Math.abs(prev.width - sr.width) > 1 || Math.abs(prev.height - sr.height) > 1
        ? { width: sr.width, height: sr.height }
        : prev
    );

    const dpr = Math.min(1.75, window.devicePixelRatio || 1);
    rendererRef.current?.resize(sr.width, sr.height, dpr);

    const dorsal = dorsalRef.current;
    if (dorsal) {
      const dr = dorsal.getBoundingClientRect();
      dorsalRectRef.current = {
        x: (dr.left - sr.left) / sr.width,
        y: (dr.top - sr.top) / sr.height,
        w: dr.width / sr.width,
        h: dr.height / sr.height,
      };
    }
  }, []);

  // Touch & click handlers on the specimen plate
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        isTouchActiveRef.current = true;
        loupePhysicsRef.current.autoParkActive = false;
      } else {
        loupePhysicsRef.current.autoParkActive = false;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        isTouchActiveRef.current = false;
        touchReleaseTimeRef.current = performance.now();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a')) return;
      const sr = section.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0) return;
      const lp = loupePhysicsRef.current;
      lp.clickX = Math.max(0, Math.min(1, (e.clientX - sr.left) / sr.width));
      lp.clickY = Math.max(0, Math.min(1, (e.clientY - sr.top) / sr.height));
      lp.clickSnapAge = 0;
      lp.clickSnapStrength = reducedMotionRef.current ? 0.35 : 1.0;
      lp.autoParkActive = false;
      if (e.pointerType === 'touch') {
        isTouchActiveRef.current = true;
      }
    };

    section.addEventListener('pointermove', onPointerMove, { passive: true });
    section.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    return () => {
      section.removeEventListener('pointermove', onPointerMove);
      section.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  // Scroll tracking (gentle carapace sink & dorsal perspective tilt)
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const h = Math.max(1, sectionRef.current?.clientHeight || window.innerHeight);
        const p = Math.max(0, Math.min(1, window.scrollY / h));
        scrollRef.current = p;
        sectionRef.current?.style.setProperty('--hero-scroll', p.toFixed(4));
        setScrollNorm((prev) => (Math.abs(prev - p) > 0.008 ? p : prev));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Main WebGPU -> WebGL2 -> Canvas2D lifecycle & rAF render loop
  useEffect(() => {
    const host = canvasHostRef.current;
    const section = sectionRef.current;
    if (!host || !section) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onMq = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.('change', onMq);

    let disposed = false;
    let rafId = 0;
    let paused = document.hidden;
    const startTime = performance.now();
    let lastTime = startTime;
    let simTime = 0;
    let lastProximityCallout = 0;

    const isDisposed = () => disposed;

    void createSpecimenRenderer(host, isDisposed, (backend) => {
      if (!disposed) setActiveBackend(backend);
    }).then((instance) => {
      if (disposed) {
        instance?.destroy();
        return;
      }
      rendererRef.current = instance;
      measureLayout();
    });

    const ro = new ResizeObserver(() => measureLayout());
    ro.observe(section);
    if (dorsalRef.current) ro.observe(dorsalRef.current);
    window.addEventListener('resize', measureLayout, { passive: true });

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const tick = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      if (paused) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const reduced = reducedMotionRef.current;
      if (!reduced) {
        simTime += dt;
      }

      const { width: w, height: h } = sizeRef.current;
      if (w < 4 || h < 4) return;
      const dpr = Math.min(1.75, window.devicePixelRatio || 1);
      const isMobile = w / Math.max(1, h) < 0.85;
      const ptr = pointerRef.current;
      const lp = loupePhysicsRef.current;

      // Default parked position over right antenna & pronotum honeycomb (exact homage to reference.png!)
      const m = getBeetleMetrics(w, h, scrollRef.current);
      const park = beetleLocalToPx(BEETLE_ANCHORS.loupePark.bx, BEETLE_ANCHORS.loupePark.by, m);
      const parkX = park.x / Math.max(1, w);
      const parkY = park.y / Math.max(1, h);

      if (!lp.initialized) {
        lp.x = parkX;
        lp.y = parkY;
        lp.r = isMobile ? 74 : Math.min(108, Math.max(82, w * 0.072));
        lp.alpha = isMobile ? 0 : 0.96;
        lp.initialized = true;
      }

      // Target coordinates for spring loupe
      const usePark = lp.autoParkActive && !isMobile;
      const targetX = usePark ? parkX : ptr.tx;
      const targetY = usePark ? parkY : ptr.ty;

      // Underdamped spring physics (stiffness: 260, damping: 24)
      if (reduced) {
        lp.x = targetX;
        lp.y = targetY;
        lp.vx = 0;
        lp.vy = 0;
      } else {
        const k = 220;
        const c = 22;
        lp.vx += ((targetX - lp.x) * k - lp.vx * c) * dt;
        lp.vy += ((targetY - lp.y) * k - lp.vy * c) * dt;
        lp.x = Math.max(-0.08, Math.min(1.08, lp.x + lp.vx * dt));
        lp.y = Math.max(-0.08, Math.min(1.08, lp.y + lp.vy * dt));
      }

      // Click focus-snap pulse decay
      if (lp.clickSnapStrength > 0.002) {
        lp.clickSnapAge += dt;
        lp.clickSnapStrength *= Math.exp(-3.6 * dt);
      } else {
        lp.clickSnapStrength = 0;
      }

      // Base loupe radius reacts to anatomy callout hover + click diaphragm snap!
      const baseR = isMobile ? 76 : Math.min(110, Math.max(84, w * 0.073));
      const hoverBoost = hoveredCalloutRef.current > 0 ? 12 : 0;
      const snapWave =
        lp.clickSnapStrength > 0.01
          ? -Math.sin(Math.min(Math.PI * 1.4, lp.clickSnapAge * 13.5)) * 24 * lp.clickSnapStrength
          : 0;
      const targetR = baseR + hoverBoost + snapWave;
      lp.r += (targetR - lp.r) * (reduced ? 1 : Math.min(1, dt * 16));

      // Touch loupe fades gently 650ms after finger release
      let targetAlpha = 1;
      if (isMobile) {
        if (isTouchActiveRef.current) {
          targetAlpha = 1;
        } else {
          const sinceUp = performance.now() - touchReleaseTimeRef.current;
          targetAlpha = touchReleaseTimeRef.current > 0 && sinceUp < 650 ? 1 - sinceUp / 650 : 0;
        }
      } else if (!lp.autoParkActive && !ptr.active && Math.hypot(lp.vx, lp.vy) < 0.05) {
        // Keep glass softly present even near frame edges so desktop looks effortlessly museum-alive
        targetAlpha = 0.92;
      }
      lp.alpha += (targetAlpha - lp.alpha) * Math.min(1, dt * 8);

      // Highlight anatomy callout smoothly if loupe hovers directly over an organ anchor
      if (!isMobile && !lp.autoParkActive && ptr.active && hoveredCalloutRef.current === 0) {
        let nearest = 0;
        let minD = m.unit * 0.22;
        for (const item of ANATOMY_CALLOUTS) {
          const ap = beetleLocalToPx(BEETLE_ANCHORS[item.key].bx, BEETLE_ANCHORS[item.key].by, m);
          const d = Math.hypot(lp.x * w - ap.x, lp.y * h - ap.y);
          if (d < minD) {
            minD = d;
            nearest = item.id;
          }
        }
        if (nearest !== lastProximityCallout) {
          lastProximityCallout = nearest;
        }
      } else {
        lastProximityCallout = 0;
      }

      const activeId = hoveredCalloutRef.current || lastProximityCallout;

      // Sync crisp optical reticle overlay ring (zero React re-renders!)
      const ret = reticleRef.current;
      if (ret) {
        const px = lp.x * w;
        const py = lp.y * h;
        const dia = lp.r * 2;
        ret.style.opacity = lp.alpha.toFixed(3);
        ret.style.width = `${dia.toFixed(1)}px`;
        ret.style.height = `${dia.toFixed(1)}px`;
        ret.style.transform = `translate3d(${(px - lp.r).toFixed(1)}px, ${(py - lp.r).toFixed(1)}px, 0)`;
      }

      const dorsal = dorsalRectRef.current;
      const renderer = rendererRef.current;
      if (renderer) {
        renderer.render({
          width: w,
          height: h,
          dpr,
          time: reduced ? 12.0 : simTime,
          pointerX: ptr.x,
          pointerY: ptr.y,
          velX: lp.vx,
          velY: lp.vy,
          loupeX: lp.x,
          loupeY: lp.y,
          loupeRadiusPx: lp.r,
          zoom: zoomRef.current,
          speed: reduced ? 0 : Math.hypot(lp.vx, lp.vy),
          loupeAlpha: lp.alpha,
          clickPulse: lp.clickSnapStrength,
          clickAge: lp.clickSnapAge,
          clickX: lp.clickX,
          clickY: lp.clickY,
          dorsalX: dorsal.x,
          dorsalY: dorsal.y,
          dorsalW: dorsal.w,
          dorsalH: dorsal.h,
          scroll: scrollRef.current,
          reducedMotion: reduced,
          activeCallout: activeId,
          intro: revealedRef.current ? 1.0 : 0.0,
        });
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', measureLayout);
      document.removeEventListener('visibilitychange', onVisibility);
      mq.removeEventListener?.('change', onMq);
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, [measureLayout, pointerRef]);

  const handleCycleZoom = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setZoomIndex((i) => (i + 1) % ZOOM_STEPS.length);
    const lp = loupePhysicsRef.current;
    lp.clickSnapAge = 0;
    lp.clickSnapStrength = 0.72;
  };

  const handlePulseFlare = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onFlare();
    const lp = loupePhysicsRef.current;
    lp.clickX = lp.x;
    lp.clickY = lp.y;
    lp.clickSnapAge = 0;
    lp.clickSnapStrength = 1.0;
  };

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

  const handleJumpSocials = createJumpSocialsHandler(onUwuClick, onNavigateSection);

  const allLanded =
    morphTargets.namePnilVisible &&
    morphTargets.emailPnilmeVisible &&
    morphTargets.handlePnilVisible;
  const companionStyle: CSSProperties = getHeroCompanionStyle(revealed, allLanded);

  // Exact shared pixel coordinates for SVG leader lines & italic serif callouts
  const { width: vw, height: vh } = viewport;
  const m = getBeetleMetrics(vw, vh, scrollNorm);
  const isMobile = m.isMobile;
  const pt = (key: keyof typeof BEETLE_ANCHORS) =>
    beetleLocalToPx(BEETLE_ANCHORS[key].bx, BEETLE_ANCHORS[key].by, m);

  const pOmm = pt('ommatidia');
  const pVer = pt('vertex');
  const pAnt = pt('antennae');
  const pPro = pt('pronotum');
  const pMan = pt('mandibles');
  const pEly = pt('elytra');

  // Leader-line elbows & label anchors scaled cleanly to beetle unit
  const u = m.unit;
  const calloutGeometry: Record<
    string,
    { path: string; labelX: number; labelY: number; align: 'start' | 'middle' | 'end'; dot: { x: number; y: number } }
  > = {
    ommatidia: {
      dot: pOmm,
      path: isMobile
        ? `M ${pOmm.x} ${pOmm.y} L ${pOmm.x - u * 0.20} ${pOmm.y - u * 0.44} L ${pOmm.x - u * 0.46} ${pOmm.y - u * 0.44}`
        : `M ${pOmm.x} ${pOmm.y} L ${pOmm.x - u * 0.14} ${pOmm.y - u * 0.56} L ${pOmm.x - u * 0.34} ${pOmm.y - u * 0.56}`,
      labelX: isMobile ? pOmm.x - u * 0.48 : pOmm.x - u * 0.35,
      labelY: isMobile ? pOmm.y - u * 0.50 : pOmm.y - u * 0.62,
      align: isMobile ? 'start' : 'end',
    },
    vertex: {
      dot: pVer,
      path: isMobile
        ? `M ${pVer.x} ${pVer.y} L ${pVer.x} ${pVer.y - u * 0.42}`
        : `M ${pVer.x} ${pVer.y} L ${pVer.x} ${pVer.y - u * 0.44}`,
      labelX: pVer.x,
      labelY: isMobile ? pVer.y - u * 0.49 : pVer.y - u * 0.52,
      align: 'middle',
    },
    antennae: {
      dot: pAnt,
      path: `M ${pAnt.x} ${pAnt.y} L ${pAnt.x + u * 0.26} ${pAnt.y + u * 0.38} L ${pAnt.x + u * 0.48} ${pAnt.y + u * 0.38}`,
      labelX: pAnt.x + u * 0.50,
      labelY: pAnt.y + u * 0.32,
      align: 'start',
    },
    pronotum: {
      dot: pPro,
      path: `M ${pPro.x} ${pPro.y} L ${pPro.x - u * 0.30} ${pPro.y - u * 0.26} L ${pPro.x - u * 0.50} ${pPro.y - u * 0.26}`,
      labelX: pPro.x - u * 0.52,
      labelY: pPro.y - u * 0.31,
      align: 'end',
    },
    mandibles: {
      dot: pMan,
      path: `M ${pMan.x} ${pMan.y} L ${pMan.x - u * 0.94} ${pMan.y}`,
      labelX: pMan.x - u * 0.94,
      labelY: pMan.y - u * 0.08,
      align: 'start',
    },
    elytra: {
      dot: pEly,
      path: isMobile
        ? `M ${pEly.x} ${pEly.y} L ${pEly.x + u * 0.08} ${pEly.y - u * 0.22} L ${pEly.x + u * 0.14} ${pEly.y - u * 0.22}`
        : `M ${pEly.x} ${pEly.y} L ${pEly.x + u * 0.18} ${pEly.y - u * 0.22} L ${pEly.x + u * 0.32} ${pEly.y - u * 0.22}`,
      labelX: isMobile ? pEly.x + u * 0.06 : pEly.x + u * 0.32,
      labelY: isMobile ? pEly.y - u * 0.28 : pEly.y - u * 0.29,
      align: isMobile ? 'end' : 'start',
    },
  };

  const activeNote =
    activeCallout > 0
      ? ANATOMY_CALLOUTS.find((c) => c.id === activeCallout)?.note ?? ''
      : '';

  const currentZoom = ZOOM_STEPS[zoomIndex];

  return (
    <section
      id="top"
      ref={sectionRef}
      className={`hero-poster hero-theme--specimen${uwuHovered ? ' is-uwu-hover' : ''}`}
      aria-label="Swapnil — pnil.me"
    >
      {/* Full-bleed WebGPU WGSL / WebGL2 GLSL / Canvas2D Shader Layer */}
      <div className="specimen-canvas-host" ref={canvasHostRef} aria-hidden="true" />

      {/* Optical Loupe Reticle Ring (synced directly to spring physics in rAF) */}
      <div className="specimen-loupe-reticle" ref={reticleRef} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="specimen-reticle-svg">
          <circle cx="50" cy="50" r="49" fill="none" stroke="rgba(245, 177, 190, 0.36)" strokeWidth="0.6" />
          <line x1="50" y1="0" x2="50" y2="5" stroke="rgba(245, 177, 190, 0.55)" strokeWidth="0.7" />
          <line x1="50" y1="95" x2="50" y2="100" stroke="rgba(245, 177, 190, 0.55)" strokeWidth="0.7" />
          <line x1="0" y1="50" x2="5" y2="50" stroke="rgba(245, 177, 190, 0.55)" strokeWidth="0.7" />
          <line x1="95" y1="50" x2="100" y2="50" stroke="rgba(245, 177, 190, 0.55)" strokeWidth="0.7" />
        </svg>
      </div>

      {/* Rounded 1px Technical Specimen Frame + Grid Hairlines + Corner Sparkles */}
      <div className="specimen-frame" style={companionStyle} aria-hidden="true">
        <span className="specimen-grid-v specimen-grid-v1" />
        <span className="specimen-grid-v specimen-grid-v2" />
        <span className="specimen-grid-v specimen-grid-v3" />
        <span className="specimen-grid-h specimen-grid-h1" />
        <span className="specimen-grid-h specimen-grid-h2" />

        {/* Corner 4-point Y2K sparkle stars */}
        <svg className="specimen-corner-star specimen-corner-star--tl" viewBox="0 0 24 24">
          <path d="M12 1C12.7 7.6 16.4 11.3 23 12C16.4 12.7 12.7 16.4 12 23C11.3 16.4 7.6 12.7 1 12C7.6 11.3 11.3 7.6 12 1Z" />
        </svg>
        <svg className="specimen-corner-star specimen-corner-star--tr" viewBox="0 0 24 24">
          <path d="M12 1C12.7 7.6 16.4 11.3 23 12C16.4 12.7 12.7 16.4 12 23C11.3 16.4 7.6 12.7 1 12C7.6 11.3 11.3 7.6 12 1Z" />
        </svg>
        <svg className="specimen-corner-star specimen-corner-star--bl" viewBox="0 0 24 24">
          <path d="M12 1C12.7 7.6 16.4 11.3 23 12C16.4 12.7 12.7 16.4 12 23C11.3 16.4 7.6 12.7 1 12C7.6 11.3 11.3 7.6 12 1Z" />
        </svg>
        <svg className="specimen-corner-star specimen-corner-star--br" viewBox="0 0 24 24">
          <path d="M12 1C12.7 7.6 16.4 11.3 23 12C16.4 12.7 12.7 16.4 12 23C11.3 16.4 7.6 12.7 1 12C7.6 11.3 11.3 7.6 12 1Z" />
        </svg>
      </div>

      {/* Interactive SVG Orthogonal Hairline Leader Lines & Italic Serif Callouts */}
      <svg
        className="specimen-callouts-svg"
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="none"
        style={companionStyle}
        aria-hidden="false"
      >
        {ANATOMY_CALLOUTS.filter((c) => !isMobile || c.mobile).map((c) => {
          const g = calloutGeometry[c.key];
          if (!g) return null;
          const isActive = activeCallout === c.id;
          return (
            <g
              key={c.key}
              className={`specimen-callout${isActive ? ' is-active' : ''}`}
              onPointerEnter={() => setActiveCallout(c.id)}
              onPointerLeave={() => setActiveCallout(0)}
              onClick={(e) => {
                e.stopPropagation();
                setActiveCallout((prev) => (prev === c.id ? 0 : c.id));
              }}
            >
              <path d={g.path} className="specimen-leader-line" fill="none" />
              <circle cx={g.dot.x} cy={g.dot.y} r={isActive ? 4.4 : 2.8} className="specimen-leader-dot" />
              {isActive && (
                <circle cx={g.dot.x} cy={g.dot.y} r="9" className="specimen-leader-halo" fill="none" />
              )}
              <text
                x={g.labelX}
                y={g.labelY}
                textAnchor={g.align}
                className="specimen-callout-label"
              >
                {c.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Main Poster Foreground Stage (Zero transforms on morph ancestors!) */}
      <div className="specimen-stage">
        {/* Top Row: Monumental Dual Wordmark + Upper-Right Checkerboard Ribbon & Arrow */}
        <div className="specimen-top-grid">
          <div className="specimen-wordmark-wrap">
            <div className="specimen-name-row">
              <div className="specimen-prefix-col" style={companionStyle} aria-hidden="true">
                <span className="specimen-me-label">me:</span>
                <svg className="specimen-title-star" viewBox="0 0 64 64">
                  <defs>
                    <linearGradient id="specimenStarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f5b1be" />
                      <stop offset="55%" stopColor="#dc7086" />
                      <stop offset="100%" stopColor="#b0445e" />
                    </linearGradient>
                  </defs>
                  <path
                    fill="url(#specimenStarGrad)"
                    d="M32 2C34 21 43 30 62 32C43 34 34 43 32 62C30 43 21 34 2 32C21 30 30 21 32 2Z"
                  />
                </svg>
              </div>
              <h1 className="specimen-name-solid">
                <span className="specimen-name-swa" style={companionStyle}>
                  Swa
                </span>
                <span
                  className="specimen-name-pnil"
                  data-morph-target="name-pnil"
                  style={getMorphTargetStyle(morphTargets.namePnilVisible)}
                >
                  pnil
                </span>
              </h1>
            </div>

            <div className="specimen-handle-row">
              <button
                type="button"
                className="specimen-handle-btn"
                onClick={handleJumpSocials}
                onPointerEnter={() => setUwuHovered(true)}
                onPointerLeave={() => setUwuHovered(false)}
                aria-label="Jump to social handles (@suwupnil)"
                title="Jump to socials (uwu)"
              >
                <span className="specimen-handle-prefix" style={companionStyle}>
                  <span>s</span>
                  <span className="specimen-uwu-seg">uwu</span>
                </span>
                <span
                  className="specimen-handle-pnil"
                  data-morph-target="handle-pnil"
                  style={getMorphTargetStyle(morphTargets.handlePnilVisible)}
                >
                  pnil
                </span>
              </button>
            </div>
          </div>

          {/* Upper-right Y2K acid motif: 2-row stepped checkerboard + bold ↗ arrow */}
          <div className="specimen-acid-ribbon" style={companionStyle} aria-hidden="true">
            <svg viewBox="0 0 170 58" className="specimen-checker-svg">
              {/* Row 1 (4 crisp blocks) */}
              <rect x="0" y="6" width="24" height="22" />
              <rect x="48" y="6" width="24" height="22" />
              <rect x="96" y="6" width="24" height="22" />
              <rect x="144" y="6" width="24" height="22" />
              {/* Row 2 (3 staggered blocks) */}
              <rect x="24" y="28" width="24" height="22" />
              <rect x="72" y="28" width="24" height="22" />
              <rect x="120" y="28" width="24" height="22" />
            </svg>
            <svg viewBox="0 0 54 54" className="specimen-ne-arrow">
              <path
                d="M11 43 L42 12 M18 12 H42 V36"
                fill="none"
                strokeWidth="7"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
          </div>
        </div>

        {/* Mid Row: Narrow Editorial Bio Column (left) & Dorsal 4mm × 5mm Slide Frame (right) */}
        <div className="specimen-mid-grid">
          <p className="specimen-bio" style={companionStyle}>
            suwupnil is an independent systems specimen cataloging Blood rewrites, GPU
            shaders, Discord MCP agents, and DaVinci Resolve craft.
          </p>

          <div className="specimen-dorsal-wrap" style={companionStyle}>
            <div className="specimen-dorsal-frame" ref={dorsalRef}>
              {activeNote && (
                <span className="specimen-dorsal-note">{activeNote}</span>
              )}
            </div>
            <span className="specimen-scale-4mm" aria-hidden="true">
              4mm
            </span>
            <span className="specimen-scale-5mm" aria-hidden="true">
              5mm
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Telemetry Bar (matching reference.png + exact email morph anchor!) */}
      <div
        className="specimen-bottom-bar"
        style={{
          opacity: allLanded ? 1 : revealed ? 1 : 0,
          transition: allLanded ? 'none' : 'opacity 420ms ease 180ms',
        }}
      >
        <div className="specimen-contact">
          <button
            type="button"
            className="specimen-contact-btn"
            onClick={onCopyEmail}
            aria-label="Copy email address sw@pnil.me"
          >
            <span className="specimen-contact-prefix" style={companionStyle}>
              contact:
            </span>
            <span className="specimen-contact-addr">
              <span className="specimen-contact-sw" style={companionStyle}>
                sw@
              </span>
              <span
                className="specimen-contact-domain"
                data-morph-target="email-pnilme"
                style={getMorphTargetStyle(morphTargets.emailPnilmeVisible)}
              >
                pnil.me
              </span>
            </span>
            <span className="specimen-contact-status" aria-hidden="true">
              {copiedEmail ? (
                <Check size={12} strokeWidth={2.5} />
              ) : (
                <Copy size={11} strokeWidth={2} />
              )}
            </span>
          </button>
          <a
            href="mailto:sw@pnil.me"
            className="specimen-contact-mailto"
            aria-label="Send email to sw@pnil.me"
            title="Open mail client"
          >
            <ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" />
          </a>
        </div>

        <div className="specimen-telemetry">
          {jaduMode && (
            <span className="specimen-chip specimen-chip--jadu">B · C · F · E</span>
          )}

          <button
            type="button"
            className="specimen-chip specimen-chip--zoom"
            onClick={handleCycleZoom}
            aria-label={`Loupe magnification ${currentZoom.toFixed(2)}x. Click to cycle.`}
            title="Cycle loupe magnification"
          >
            <span className="specimen-zoom-icon" aria-hidden="true">
              ◎
            </span>
            <span>{currentZoom.toFixed(2).replace(/\.00$/, '.0')}×</span>
          </button>

          <button
            type="button"
            className="specimen-chip specimen-chip--backend"
            onClick={handlePulseFlare}
            aria-label={`Renderer backend: ${HERO_BACKEND_LABEL[activeBackend]}. Click to pulse optics.`}
            title="Pulse specimen optics"
          >
            {HERO_BACKEND_LABEL[activeBackend].toUpperCase()}
          </button>

          <button
            type="button"
            className="specimen-chip specimen-chip--scroll"
            onClick={handleScrollDown}
            aria-label="Scroll to work"
          >
            <span>SCROLL</span>
            <ArrowDown size={11} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

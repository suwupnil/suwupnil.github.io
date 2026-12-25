import { useEffect, useRef } from 'react';
import {
  mountHorizonRenderer,
  type HorizonRendererInstance,
} from '../shaders/horizonRenderer';
import type { RendererBackend } from '../shaders/horizonShaders';

export interface HorizonCanvasProps {
  onBackendChange?: (backend: RendererBackend) => void;
  flarePulse?: number;
  introProgress?: number;
  revealed?: boolean;
}

export function HorizonCanvas({
  onBackendChange,
  flarePulse = 0,
  introProgress = 0,
  revealed = false,
}: HorizonCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onBackendChangeRef = useRef(onBackendChange);
  const introTargetRef = useRef(revealed ? Math.max(introProgress, 1) : introProgress);
  const flareImpulseRef = useRef(0);
  const lastFlarePulseRef = useRef(flarePulse);
  const triggerRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onBackendChangeRef.current = onBackendChange;
  }, [onBackendChange]);

  useEffect(() => {
    introTargetRef.current = revealed ? Math.max(introProgress, 0.999) : introProgress;
    triggerRenderRef.current?.();
  }, [introProgress, revealed]);

  useEffect(() => {
    if (flarePulse > lastFlarePulseRef.current) {
      flareImpulseRef.current = Math.min(1.85, flareImpulseRef.current + 1.0);
      triggerRenderRef.current?.();
    }
    lastFlarePulseRef.current = flarePulse;
  }, [flarePulse]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let renderer: HorizonRendererInstance | null = null;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = prefersReduced ? 12.0 : 0.0;
    let hidden = document.hidden;

    const mouseTarget = { x: 0.5, y: 0.5 };
    const mouse = { x: 0.5, y: 0.5 };
    let scrollTarget = window.scrollY / Math.max(window.innerHeight, 1);
    let scroll = scrollTarget;
    let intro = introTargetRef.current;
    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    const drawFrame = () => {
      if (!renderer || disposed) return;
      renderer.render({
        width,
        height,
        dpr,
        time: elapsed,
        scroll,
        mouseX: mouse.x,
        mouseY: mouse.y,
        intro,
        flare: flareImpulseRef.current,
        reducedMotion: prefersReduced,
      });
    };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      renderer?.resize(width, height, dpr);
      drawFrame();
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      if (disposed || hidden) return;

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTs) * 0.001));
      lastTs = nowMs;

      if (!prefersReduced) {
        elapsed += dt;
      }

      const pointerLerp = prefersReduced ? 1 : 1 - Math.exp(-dt * 5.2);
      mouse.x += (mouseTarget.x - mouse.x) * pointerLerp;
      mouse.y += (mouseTarget.y - mouse.y) * pointerLerp;

      const scrollLerp = prefersReduced ? 1 : 1 - Math.exp(-dt * 9.5);
      scroll += (scrollTarget - scroll) * scrollLerp;

      const targetIntro = Math.max(0, Math.min(1, introTargetRef.current));
      const introLerp = prefersReduced ? 1 : 1 - Math.exp(-dt * 7.8);
      intro += (targetIntro - intro) * introLerp;
      if (Math.abs(targetIntro - intro) < 0.001) intro = targetIntro;

      if (flareImpulseRef.current > 0.001) {
        flareImpulseRef.current *= Math.exp(-dt * (prefersReduced ? 4.5 : 2.6));
        if (flareImpulseRef.current < 0.002) flareImpulseRef.current = 0;
      }

      drawFrame();

      const needsMore =
        !prefersReduced ||
        Math.abs(targetIntro - intro) > 0.001 ||
        Math.abs(scrollTarget - scroll) > 0.001 ||
        flareImpulseRef.current > 0.002;
      if (needsMore) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleFrame = () => {
      if (disposed || hidden || rafId) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    triggerRenderRef.current = scheduleFrame;

    const onPointerMove = (e: PointerEvent) => {
      mouseTarget.x = Math.max(0, Math.min(1, e.clientX / Math.max(window.innerWidth, 1)));
      mouseTarget.y = Math.max(0, Math.min(1, e.clientY / Math.max(window.innerHeight, 1)));
      if (prefersReduced) {
        mouse.x = mouseTarget.x;
        mouse.y = mouseTarget.y;
        drawFrame();
      }
    };

    const onPointerLeave = () => {
      mouseTarget.x = 0.5;
      mouseTarget.y = 0.5;
    };

    const onScroll = () => {
      scrollTarget = Math.max(0, window.scrollY / Math.max(window.innerHeight, 1));
      if (prefersReduced) {
        scroll = scrollTarget;
        drawFrame();
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden) {
        scheduleFrame();
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    void mountHorizonRenderer(
      container,
      (backend) => {
        if (!disposed) {
          onBackendChangeRef.current?.(backend);
        }
      },
      () => disposed
    ).then((instance) => {
      if (disposed) {
        instance.destroy();
        return;
      }
      renderer = instance;
      resize();
      scheduleFrame();
    });

    return () => {
      disposed = true;
      triggerRenderRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer?.destroy();
      renderer = null;
    };
  }, []);

  return <div ref={containerRef} className="horizon-canvas-layer" aria-hidden="true" />;
}

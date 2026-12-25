import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type { HeroPointerState } from './types';

export interface UseHeroPointerOptions {
  /** Optional element ref to measure normalized coords against (defaults to viewport). */
  containerRef?: RefObject<HTMLElement | null>;
  /** Exponential smoothing factor for position follow (higher = snappier). Default: 10. */
  smoothing?: number;
  /** Sync CSS custom properties (--ptr-x, --ptr-y, --ptr-vx, --ptr-vy, --ptr-speed, --ptr-active) on containerRef. Default: true. */
  syncCssVars?: boolean;
  /** Optional callback invoked on every animation frame with the latest smoothed telemetry. */
  onFrame?: (state: Readonly<HeroPointerState>, dt: number) => void;
}

function createInitialState(): HeroPointerState {
  return {
    x: 0.5,
    y: 0.5,
    tx: 0.5,
    ty: 0.5,
    vx: 0,
    vy: 0,
    speed: 0,
    px: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 0,
    py: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 0,
    active: false,
    ripple: { x: 0.5, y: 0.5, strength: 0, age: 0 },
  };
}

/**
 * High-frequency smoothed pointer, velocity, and click-ripple telemetry hook.
 * Mutates a ref (and optionally CSS variables on containerRef) inside rAF so
 * WebGPU / WebGL2 / Canvas2D shaders and CSS effects run at 60fps with zero React re-renders.
 */
export function useHeroPointer(
  options: UseHeroPointerOptions = {}
): MutableRefObject<HeroPointerState> {
  const { containerRef, smoothing = 10, syncCssVars = true, onFrame } = options;
  const stateRef = useRef<HeroPointerState>(createInitialState());
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state = stateRef.current;

    const getBounds = () => {
      const el = containerRef?.current;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return r;
      }
      return {
        left: 0,
        top: 0,
        width: window.innerWidth || 1,
        height: window.innerHeight || 1,
      };
    };

    const setFromClient = (clientX: number, clientY: number) => {
      const b = getBounds();
      const px = clientX - b.left;
      const py = clientY - b.top;
      const nx = Math.max(0, Math.min(1, px / b.width));
      const ny = Math.max(0, Math.min(1, py / b.height));
      state.px = px;
      state.py = py;
      state.tx = nx;
      state.ty = ny;
      state.active =
        clientX >= b.left &&
        clientX <= b.left + b.width &&
        clientY >= b.top &&
        clientY <= b.top + b.height;
    };

    const onPointerMove = (e: PointerEvent) => {
      setFromClient(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      setFromClient(e.clientX, e.clientY);
      state.ripple.x = state.tx;
      state.ripple.y = state.ty;
      state.ripple.strength = prefersReduced ? 0.25 : 1;
      state.ripple.age = 0;
    };

    const onPointerLeave = () => {
      state.active = false;
    };

    const onWindowBlur = () => {
      state.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onWindowBlur);

    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const prevX = state.x;
      const prevY = state.y;

      const blend = prefersReduced ? 1 : 1 - Math.exp(-smoothing * dt);
      state.x += (state.tx - state.x) * blend;
      state.y += (state.ty - state.y) * blend;

      const instVx = (state.x - prevX) / dt;
      const instVy = (state.y - prevY) / dt;
      const velBlend = 1 - Math.exp(-14 * dt);
      state.vx += (instVx - state.vx) * velBlend;
      state.vy += (instVy - state.vy) * velBlend;
      state.speed = prefersReduced ? 0 : Math.min(8, Math.hypot(state.vx, state.vy));

      if (state.ripple.strength > 0.001) {
        state.ripple.age += dt;
        state.ripple.strength *= Math.exp(-2.8 * dt);
      } else {
        state.ripple.strength = 0;
      }

      if (syncCssVars && containerRef?.current) {
        const s = containerRef.current.style;
        s.setProperty('--ptr-x', state.x.toFixed(4));
        s.setProperty('--ptr-y', state.y.toFixed(4));
        s.setProperty('--ptr-vx', state.vx.toFixed(4));
        s.setProperty('--ptr-vy', state.vy.toFixed(4));
        s.setProperty('--ptr-speed', state.speed.toFixed(4));
        s.setProperty('--ptr-active', state.active ? '1' : '0');
        s.setProperty('--ptr-ripple', state.ripple.strength.toFixed(4));
      }

      onFrameRef.current?.(state, dt);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [containerRef, smoothing, syncCssVars]);

  return stateRef;
}

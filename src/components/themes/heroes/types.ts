import type { ThemeConfig } from '../../../data/themes';

export type RendererBackend = 'webgpu' | 'webgl2' | 'canvas2d';

export type MorphTargetId = 'name' | 'email' | 'handle';

export type SectionId = 'top' | 'work' | 'craft' | 'socials';

export interface MorphTargetVisibility {
  namePnilVisible: boolean;
  emailPnilmeVisible: boolean;
  handlePnilVisible: boolean;
}

export interface ThemeHeroProps {
  theme: ThemeConfig;
  revealed: boolean;
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onFlare: () => void;
  onUwuClick?: (x: number, y: number) => void;
  onNavigateSection?: (id: SectionId) => void;
  rendererBackend: RendererBackend;
  jaduMode: boolean;
  morphTargets: MorphTargetVisibility;
}

export interface HeroPointerRipple {
  x: number;
  y: number;
  strength: number;
  age: number;
}

export interface HeroPointerState {
  /** Normalized cursor coordinates in [0, 1] relative to the hero box or viewport */
  x: number;
  y: number;
  /** Target (unsmoothed) normalized coordinates in [0, 1] */
  tx: number;
  ty: number;
  /** Smoothed normalized velocity (units per second) */
  vx: number;
  vy: number;
  /** Smoothed cursor speed magnitude (clamped >= 0) */
  speed: number;
  /** Pixel coordinates relative to the tracked container / viewport */
  px: number;
  py: number;
  /** Whether the pointer is currently inside / active */
  active: boolean;
  /** Most recent click ripple telemetry (strength decays exponentially to 0) */
  ripple: HeroPointerRipple;
}

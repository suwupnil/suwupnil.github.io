import { HorizonCanvas } from '../HorizonCanvas';
import type { ThemeId } from '../../data/themes';
import type { RendererBackend } from '../../shaders/horizonShaders';

interface HeroArtworkProps {
  themeId: ThemeId;
  onBackendChange: (backend: RendererBackend) => void;
  flarePulse: number;
  introProgress: number;
  revealed: boolean;
}

/** The horizon shader is shared only by the horizon hero. Other retained themes own their renderer. */
export function HeroArtwork({
  themeId,
  onBackendChange,
  flarePulse,
  introProgress,
  revealed,
}: HeroArtworkProps) {
  if (themeId !== 'horizon') return null;

  return (
    <HorizonCanvas
      onBackendChange={onBackendChange}
      flarePulse={flarePulse}
      introProgress={introProgress}
      revealed={revealed}
    />
  );
}

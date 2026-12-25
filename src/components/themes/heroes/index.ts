import type { ComponentType } from 'react';
import type { ThemeId } from '../../../data/themes';
import type { ThemeHeroProps } from './types';
import { SmudgeHero } from './smudge/SmudgeHero';
import { SpecimenHero } from './specimen/SpecimenHero';
import { CyanotypeHero } from './cyanotype/CyanotypeHero';

/** Custom hero registry. Horizon stays directly inside HeroSection.tsx. */
export const THEME_HEROES: Partial<Record<ThemeId, ComponentType<ThemeHeroProps>>> = {
  smudge: SmudgeHero,
  specimen: SpecimenHero,
  cyanotype: CyanotypeHero,
};

export * from './types';
export * from './useHeroPointer';
export * from './HeroPrimitives';

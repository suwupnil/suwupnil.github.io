export type ThemeId =
  | 'horizon'
  | 'smudge'
  | 'specimen'
  | 'afterglow'
  | 'requiem'
  | 'eclipse'
  | 'surge'
  | 'vortex'
  | 'cyanotype'
  | 'flare';

export interface ThemeConfig {
  id: ThemeId;
  slug: ThemeId;
  name: string;
  tagline: string;
  pinUrl: string;
  mode: 'dark' | 'light';
  /** Header contrast treatment while sitting over the top hero */
  headerOverHero: 'light-ink' | 'dark-ink';
  /** Meta theme-color hex for mobile browser chrome */
  metaThemeColor: string;
  /** Representative 3-swatch preview for the theme dock */
  swatches: [string, string, string];
  /** Google Fonts stylesheet URL (null when already loaded in index.html) */
  fontsUrl: string | null;
  /** Preloader split direction style */
  preloaderStyle: 'split-h' | 'wipe-up' | 'iris' | 'curtain-v' | 'glitch';
  /** Preloader short status label */
  preloaderLabel: string;
  /** Brief manifesto lines tailored to the hero vibe (kept concise & true to Swapnil) */
  manifesto: [string, string];
  /** CSS variables applied on :root / .app-root */
  vars: Record<string, string>;
}

const LAST_RANDOM_KEY = 'pnil_last_random_theme_v1';

export const THEMES: ThemeConfig[] = [
  {
    id: 'horizon',
    slug: 'horizon',
    name: 'Solar Horizon',
    tagline: 'Split amber risograph & Saturn nebula',
    pinUrl: 'https://in.pinterest.com/pin/1049338781949120927/',
    mode: 'dark',
    headerOverHero: 'dark-ink',
    metaThemeColor: '#060307',
    swatches: ['#f29945', '#c95186', '#060307'],
    fontsUrl: null,
    preloaderStyle: 'split-h',
    preloaderLabel: 'splitting horizon',
    manifesto: ['Systems, shaders & stories.', 'Built fast. Shipped clean.'],
    vars: {
      '--bg-void': '#060307',
      '--bg-surface': '#0d070f',
      '--bg-surface-hover': '#160d19',
      '--bg-deep': '#030104',
      '--solar': '#f29945',
      '--solar-light': '#f8c47b',
      '--solar-deep': '#e57428',
      '--ink-solar': '#090508',
      '--ink-solar-muted': '#2d1b12',
      '--ink-light': '#f4ece4',
      '--ink-muted': '#ab9aa8',
      '--ink-dim': '#82717f',
      '--orchid': '#c95186',
      '--orchid-soft': '#eb93ba',
      '--orchid-deep': '#5a173e',
      '--blood-accent': '#d94162',
      '--hairline': 'rgba(244, 236, 228, 0.14)',
      '--hairline-strong': 'rgba(244, 236, 228, 0.28)',
      '--hairline-solar': 'rgba(9, 5, 8, 0.22)',
      '--font-display': "'Unbounded', system-ui, -apple-system, sans-serif",
      '--font-body': "'Golos Text', system-ui, -apple-system, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, rgba(6, 3, 7, 0.92) 0%, rgba(10, 4, 9, 0.97) 50%, rgba(6, 3, 7, 0.96) 100%)',
      '--band-projects': 'rgba(6, 3, 7, 0.96)',
      '--band-creator': 'linear-gradient(180deg, #090706 0%, #0c0907 52%, #070506 100%)',
      '--band-creator-deck': '#080605',
      '--band-socials': 'rgba(6, 3, 7, 0.96)',
      '--header-hero-bg': 'linear-gradient(180deg, rgba(247, 193, 120, 0.54) 0%, rgba(242, 153, 69, 0.14) 100%)',
      '--header-hero-border': 'rgba(9, 5, 8, 0.14)',
      '--header-scrolled-bg': 'rgba(6, 3, 7, 0.82)',
      '--preloader-bg': '#060307',
      '--preloader-ink': '#f4ece4',
      '--preloader-accent': '#f29945',
      '--preloader-accent-2': '#eb93ba',
    },
  },
  {
    id: 'smudge',
    slug: 'smudge',
    name: 'Ink Smudge',
    tagline: 'Archival paper & molten ink trail',
    pinUrl: 'https://in.pinterest.com/pin/1122311169750595627/',
    mode: 'light',
    headerOverHero: 'dark-ink',
    metaThemeColor: '#eceae6',
    swatches: ['#eceae6', '#ff3b14', '#0b0b0e'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Space+Grotesk:wght@400;500;600;700&display=swap',
    preloaderStyle: 'wipe-up',
    preloaderLabel: 'pulling ink',
    manifesto: ['Filter, smudge & compile.', 'Keep the motion liquid.'],
    vars: {
      '--bg-void': '#eceae6',
      '--bg-surface': '#e2dfd9',
      '--bg-surface-hover': '#d6d2ca',
      '--bg-deep': '#dedad2',
      '--solar': '#d93814',
      '--solar-light': '#ff5a2f',
      '--solar-deep': '#b2270d',
      '--ink-solar': '#faf7f2',
      '--ink-solar-muted': '#f4dad2',
      '--ink-light': '#101014',
      '--ink-muted': '#47434d',
      '--ink-dim': '#66616d',
      '--orchid': '#c91f4d',
      '--orchid-soft': '#b81a44',
      '--orchid-deep': '#f3d8e0',
      '--blood-accent': '#c41e3a',
      '--hairline': 'rgba(16, 16, 20, 0.14)',
      '--hairline-strong': 'rgba(16, 16, 20, 0.28)',
      '--hairline-solar': 'rgba(255, 255, 255, 0.22)',
      '--font-display': "'Archivo Black', 'Space Grotesk', system-ui, sans-serif",
      '--font-body': "'Space Grotesk', 'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #e7e4de 0%, #edeae5 50%, #e4e0d9 100%)',
      '--band-projects': '#eceae6',
      '--band-creator': 'linear-gradient(180deg, #e4e0d9 0%, #eae7e2 52%, #e2ded7 100%)',
      '--band-creator-deck': '#ddd9d1',
      '--band-socials': '#eceae6',
      '--header-hero-bg': 'rgba(236, 234, 230, 0.72)',
      '--header-hero-border': 'rgba(16, 16, 20, 0.12)',
      '--header-scrolled-bg': 'rgba(236, 234, 230, 0.88)',
      '--preloader-bg': '#e7e4de',
      '--preloader-ink': '#0d0d11',
      '--preloader-accent': '#e63914',
      '--preloader-accent-2': '#c91f4d',
    },
  },
  {
    id: 'specimen',
    slug: 'specimen',
    name: 'Rose Specimen',
    tagline: 'Y2K acid entomology blueprint',
    pinUrl: 'https://in.pinterest.com/pin/816136763772148336/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#070406',
    swatches: ['#c2526b', '#e892a8', '#070406'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500;1,700&family=Fraunces:opsz,wght@9..144,600;9..144,800;9..144,900&display=swap',
    preloaderStyle: 'curtain-v',
    preloaderLabel: 'cataloging specimen',
    manifesto: ['Annotated code & shaders.', 'Dissected down to 4mm.'],
    vars: {
      '--bg-void': '#070406',
      '--bg-surface': '#12080d',
      '--bg-surface-hover': '#1d0d15',
      '--bg-deep': '#040203',
      '--solar': '#d95b7a',
      '--solar-light': '#f09bb0',
      '--solar-deep': '#9c314c',
      '--ink-solar': '#0b0407',
      '--ink-solar-muted': '#2a121b',
      '--ink-light': '#f6eaee',
      '--ink-muted': '#b894a0',
      '--ink-dim': '#8d6a76',
      '--orchid': '#c2526b',
      '--orchid-soft': '#f2a1b5',
      '--orchid-deep': '#4e1626',
      '--blood-accent': '#e05779',
      '--hairline': 'rgba(226, 130, 154, 0.22)',
      '--hairline-strong': 'rgba(226, 130, 154, 0.4)',
      '--hairline-solar': 'rgba(11, 4, 7, 0.22)',
      '--font-display': "'Fraunces', 'Cormorant Garamond', Georgia, serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #090407 0%, #11060b 52%, #070305 100%)',
      '--band-projects': '#070406',
      '--band-creator': 'linear-gradient(180deg, #0a0408 0%, #10070c 52%, #060305 100%)',
      '--band-creator-deck': '#0d060a',
      '--band-socials': '#070406',
      '--header-hero-bg': 'rgba(7, 4, 6, 0.66)',
      '--header-hero-border': 'rgba(226, 130, 154, 0.2)',
      '--header-scrolled-bg': 'rgba(7, 4, 6, 0.86)',
      '--preloader-bg': '#070406',
      '--preloader-ink': '#e892a8',
      '--preloader-accent': '#c2526b',
      '--preloader-accent-2': '#f5a9bc',
    },
  },
  {
    id: 'afterglow',
    slug: 'afterglow',
    name: 'Neon Afterglow',
    tagline: 'Magenta psy-tech flyer & cyan glow',
    pinUrl: 'https://in.pinterest.com/pin/611856299404100433/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#100419',
    swatches: ['#ff2e93', '#8cffe6', '#100419'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&display=swap',
    preloaderStyle: 'glitch',
    preloaderLabel: 'tuning frequency',
    manifesto: ['Live builds after midnight.', 'Loud pixels. Crisp latency.'],
    vars: {
      '--bg-void': '#0f0417',
      '--bg-surface': '#190826',
      '--bg-surface-hover': '#250c38',
      '--bg-deep': '#08020d',
      '--solar': '#ff3b9a',
      '--solar-light': '#8cffe6',
      '--solar-deep': '#c8126e',
      '--ink-solar': '#0d0314',
      '--ink-solar-muted': '#2a0c2e',
      '--ink-light': '#fff3fa',
      '--ink-muted': '#d2a8c8',
      '--ink-dim': '#9e7496',
      '--orchid': '#ff4da6',
      '--orchid-soft': '#ff9fd0',
      '--orchid-deep': '#5e0a3c',
      '--blood-accent': '#ff3377',
      '--hairline': 'rgba(255, 118, 192, 0.24)',
      '--hairline-strong': 'rgba(140, 255, 230, 0.4)',
      '--hairline-solar': 'rgba(13, 3, 20, 0.22)',
      '--font-display': "'Syne', 'Unbounded', system-ui, sans-serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #100418 0%, #170623 50%, #0d0314 100%)',
      '--band-projects': '#0e0416',
      '--band-creator': 'linear-gradient(180deg, #12051b 0%, #0f0417 52%, #0a0210 100%)',
      '--band-creator-deck': '#150620',
      '--band-socials': '#0c0313',
      '--header-hero-bg': 'rgba(16, 4, 25, 0.62)',
      '--header-hero-border': 'rgba(140, 255, 230, 0.22)',
      '--header-scrolled-bg': 'rgba(14, 4, 22, 0.86)',
      '--preloader-bg': '#100419',
      '--preloader-ink': '#9effea',
      '--preloader-accent': '#ff2e93',
      '--preloader-accent-2': '#8cffe6',
    },
  },
  {
    id: 'requiem',
    slug: 'requiem',
    name: 'Cyan Requiem',
    tagline: 'Triple-arch halftone sky triptych',
    pinUrl: 'https://in.pinterest.com/pin/697917273548326145/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#121314',
    swatches: ['#4ea4c2', '#e8e5dd', '#141516'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500&display=swap',
    preloaderStyle: 'curtain-v',
    preloaderLabel: 'opening triptych',
    manifesto: ['Architecture in three arches.', 'Quiet craft, crisp pixels.'],
    vars: {
      '--bg-void': '#121314',
      '--bg-surface': '#191c1e',
      '--bg-surface-hover': '#22272a',
      '--bg-deep': '#0b0c0d',
      '--solar': '#5cb2cf',
      '--solar-light': '#9ad6eb',
      '--solar-deep': '#2f728a',
      '--ink-solar': '#0b1114',
      '--ink-solar-muted': '#1f2e34',
      '--ink-light': '#ebe8e0',
      '--ink-muted': '#a6b1b5',
      '--ink-dim': '#7a878c',
      '--orchid': '#77b6cc',
      '--orchid-soft': '#b4e0ee',
      '--orchid-deep': '#1c3e4a',
      '--blood-accent': '#68b9d4',
      '--hairline': 'rgba(235, 232, 224, 0.16)',
      '--hairline-strong': 'rgba(130, 198, 222, 0.34)',
      '--hairline-solar': 'rgba(11, 17, 20, 0.22)',
      '--font-display': "'Cinzel', 'Cormorant Garamond', Georgia, serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #121415 0%, #161a1c 50%, #111314 100%)',
      '--band-projects': '#121314',
      '--band-creator': 'linear-gradient(180deg, #131618 0%, #101314 52%, #0e1011 100%)',
      '--band-creator-deck': '#15191b',
      '--band-socials': '#111213',
      '--header-hero-bg': 'rgba(18, 19, 20, 0.68)',
      '--header-hero-border': 'rgba(235, 232, 224, 0.14)',
      '--header-scrolled-bg': 'rgba(16, 17, 18, 0.86)',
      '--preloader-bg': '#121314',
      '--preloader-ink': '#ebe8e0',
      '--preloader-accent': '#5cb2cf',
      '--preloader-accent-2': '#bce4f0',
    },
  },
  {
    id: 'eclipse',
    slug: 'eclipse',
    name: 'Crimson Eclipse',
    tagline: 'Celestial oxblood orrery & parchment',
    pinUrl: 'https://in.pinterest.com/pin/1065664330608435488/',
    mode: 'dark',
    headerOverHero: 'dark-ink',
    metaThemeColor: '#1b0607',
    swatches: ['#9e1f19', '#e6ca8c', '#e8dec8'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500&display=swap',
    preloaderStyle: 'iris',
    preloaderLabel: 'aligning eclipse',
    manifesto: ['Between what was & will be.', 'Code forged in alignment.'],
    vars: {
      '--bg-void': '#160607',
      '--bg-surface': '#230b0c',
      '--bg-surface-hover': '#301012',
      '--bg-deep': '#0d0304',
      '--solar': '#d94534',
      '--solar-light': '#e9cc8c',
      '--solar-deep': '#8e1b14',
      '--ink-solar': '#190606',
      '--ink-solar-muted': '#3a1412',
      '--ink-light': '#f2e8d5',
      '--ink-muted': '#c9b399',
      '--ink-dim': '#9e846c',
      '--orchid': '#c93a2b',
      '--orchid-soft': '#e9cc8c',
      '--orchid-deep': '#4f1111',
      '--blood-accent': '#dc4738',
      '--hairline': 'rgba(233, 204, 140, 0.22)',
      '--hairline-strong': 'rgba(233, 204, 140, 0.42)',
      '--hairline-solar': 'rgba(25, 6, 6, 0.24)',
      '--font-display': "'Cinzel', Georgia, serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #1a0708 0%, #24090a 50%, #150506 100%)',
      '--band-projects': '#160607',
      '--band-creator': 'linear-gradient(180deg, #18080a 0%, #1e0a0b 52%, #130506 100%)',
      '--band-creator-deck': '#1e090a',
      '--band-socials': '#140506',
      '--header-hero-bg': 'linear-gradient(180deg, rgba(232, 222, 200, 0.72) 0%, rgba(232, 222, 200, 0.16) 100%)',
      '--header-hero-border': 'rgba(25, 6, 6, 0.16)',
      '--header-scrolled-bg': 'rgba(20, 6, 7, 0.88)',
      '--preloader-bg': '#180607',
      '--preloader-ink': '#f2e8d5',
      '--preloader-accent': '#e9cc8c',
      '--preloader-accent-2': '#c9382b',
    },
  },
  {
    id: 'surge',
    slug: 'surge',
    name: 'Static Surge',
    tagline: 'Cobalt & vermilion optical collage',
    pinUrl: 'https://in.pinterest.com/pin/1110207745682494432/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#070b1a',
    swatches: ['#ff4a18', '#42b8ff', '#08102e'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&display=swap',
    preloaderStyle: 'glitch',
    preloaderLabel: 'charging surge',
    manifesto: ['Creative exploration · 21/24.', 'Hand-built systems & motion.'],
    vars: {
      '--bg-void': '#070b18',
      '--bg-surface': '#0e162e',
      '--bg-surface-hover': '#162247',
      '--bg-deep': '#040711',
      '--solar': '#ff4f1f',
      '--solar-light': '#ff8b5a',
      '--solar-deep': '#c42e08',
      '--ink-solar': '#070b18',
      '--ink-solar-muted': '#1d2238',
      '--ink-light': '#f1f6ff',
      '--ink-muted': '#9cb4d6',
      '--ink-dim': '#7189ad',
      '--orchid': '#3caeff',
      '--orchid-soft': '#8cd3ff',
      '--orchid-deep': '#0c3866',
      '--blood-accent': '#ff5226',
      '--hairline': 'rgba(130, 184, 255, 0.2)',
      '--hairline-strong': 'rgba(255, 102, 54, 0.42)',
      '--hairline-solar': 'rgba(7, 11, 24, 0.24)',
      '--font-display': "'Space Grotesk', 'Unbounded', system-ui, sans-serif",
      '--font-body': "'Space Grotesk', 'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #070b1a 0%, #0b1228 50%, #060a16 100%)',
      '--band-projects': '#070b18',
      '--band-creator': 'linear-gradient(180deg, #080d20 0%, #0a1126 52%, #050814 100%)',
      '--band-creator-deck': '#0b1228',
      '--band-socials': '#060914',
      '--header-hero-bg': 'rgba(7, 11, 24, 0.64)',
      '--header-hero-border': 'rgba(140, 211, 255, 0.18)',
      '--header-scrolled-bg': 'rgba(7, 11, 24, 0.88)',
      '--preloader-bg': '#060a1a',
      '--preloader-ink': '#f2f7ff',
      '--preloader-accent': '#ff4f1f',
      '--preloader-accent-2': '#42b8ff',
    },
  },
  {
    id: 'vortex',
    slug: 'vortex',
    name: 'Hypno Vortex',
    tagline: 'Monochrome spiral tunnel & violet glow',
    pinUrl: 'https://in.pinterest.com/pin/745697650849063217/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#08050c',
    swatches: ['#edeaf2', '#9d6bff', '#e83a56'],
    fontsUrl: null,
    preloaderStyle: 'iris',
    preloaderLabel: 'entering tunnel',
    manifesto: ['Surreal loops & shaders.', 'No brakes, straight into code.'],
    vars: {
      '--bg-void': '#08050d',
      '--bg-surface': '#130d1d',
      '--bg-surface-hover': '#1d142c',
      '--bg-deep': '#040207',
      '--solar': '#b48bff',
      '--solar-light': '#dac4ff',
      '--solar-deep': '#7440db',
      '--ink-solar': '#0b0612',
      '--ink-solar-muted': '#2a1b3d',
      '--ink-light': '#f5f2fa',
      '--ink-muted': '#b5a8c9',
      '--ink-dim': '#897aa0',
      '--orchid': '#e83f62',
      '--orchid-soft': '#d3a8ff',
      '--orchid-deep': '#3e1e6b',
      '--blood-accent': '#f04365',
      '--hairline': 'rgba(220, 200, 255, 0.16)',
      '--hairline-strong': 'rgba(220, 200, 255, 0.34)',
      '--hairline-solar': 'rgba(11, 6, 18, 0.24)',
      '--font-display': "'Unbounded', system-ui, -apple-system, sans-serif",
      '--font-body': "'Golos Text', system-ui, -apple-system, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #09060f 0%, #10091c 50%, #07040c 100%)',
      '--band-projects': '#08050d',
      '--band-creator': 'linear-gradient(180deg, #0a0611 0%, #0e0918 52%, #06040a 100%)',
      '--band-creator-deck': '#0f0a19',
      '--band-socials': '#07040b',
      '--header-hero-bg': 'rgba(8, 5, 13, 0.62)',
      '--header-hero-border': 'rgba(220, 200, 255, 0.18)',
      '--header-scrolled-bg': 'rgba(8, 5, 13, 0.88)',
      '--preloader-bg': '#08050d',
      '--preloader-ink': '#f5f2fa',
      '--preloader-accent': '#b48bff',
      '--preloader-accent-2': '#f04365',
    },
  },
  {
    id: 'cyanotype',
    slug: 'cyanotype',
    name: 'Cyanotype Cross',
    tagline: 'Bleached grunge xerox & slate blue',
    pinUrl: 'https://in.pinterest.com/pin/784681935141148930/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#121518',
    swatches: ['#6ca0bf', '#edf5fa', '#14171a'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap',
    preloaderStyle: 'split-h',
    preloaderLabel: 'exposing print',
    manifesto: ['Analog grain. Raw binaries.', 'Every frame printed loud.'],
    vars: {
      '--bg-void': '#111417',
      '--bg-surface': '#191e23',
      '--bg-surface-hover': '#222930',
      '--bg-deep': '#0a0c0e',
      '--solar': '#7ab0d1',
      '--solar-light': '#c2e1f4',
      '--solar-deep': '#44728e',
      '--ink-solar': '#0b1014',
      '--ink-solar-muted': '#22313b',
      '--ink-light': '#edf5fa',
      '--ink-muted': '#a4b9c7',
      '--ink-dim': '#778d9c',
      '--orchid': '#6aa3c4',
      '--orchid-soft': '#b8dcf0',
      '--orchid-deep': '#1c3647',
      '--blood-accent': '#7ab0d1',
      '--hairline': 'rgba(186, 218, 238, 0.16)',
      '--hairline-strong': 'rgba(186, 218, 238, 0.34)',
      '--hairline-solar': 'rgba(11, 16, 20, 0.24)',
      '--font-display': "'Archivo Black', 'Unbounded', system-ui, sans-serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #111417 0%, #161c21 50%, #0f1215 100%)',
      '--band-projects': '#111417',
      '--band-creator': 'linear-gradient(180deg, #12161a 0%, #151b20 52%, #0e1114 100%)',
      '--band-creator-deck': '#171d22',
      '--band-socials': '#0f1215',
      '--header-hero-bg': 'rgba(17, 20, 23, 0.68)',
      '--header-hero-border': 'rgba(186, 218, 238, 0.15)',
      '--header-scrolled-bg': 'rgba(15, 18, 21, 0.88)',
      '--preloader-bg': '#111417',
      '--preloader-ink': '#edf5fa',
      '--preloader-accent': '#7ab0d1',
      '--preloader-accent-2': '#c2e1f4',
    },
  },
  {
    id: 'flare',
    slug: 'flare',
    name: 'Liquify Flare',
    tagline: 'VHS black & incandescent flame streaks',
    pinUrl: 'https://in.pinterest.com/pin/1087478641305867672/',
    mode: 'dark',
    headerOverHero: 'light-ink',
    metaThemeColor: '#09080b',
    swatches: ['#ff7a2b', '#8d6bff', '#09080b'],
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap',
    preloaderStyle: 'wipe-up',
    preloaderLabel: 'igniting flare',
    manifesto: ['Rendered warm in VHS dust.', 'Small binaries, bright trails.'],
    vars: {
      '--bg-void': '#09080b',
      '--bg-surface': '#141118',
      '--bg-surface-hover': '#1e1924',
      '--bg-deep': '#050406',
      '--solar': '#ff6f2b',
      '--solar-light': '#ffbd69',
      '--solar-deep': '#c73616',
      '--ink-solar': '#0d0604',
      '--ink-solar-muted': '#33170d',
      '--ink-light': '#fcf8f4',
      '--ink-muted': '#c2b3b8',
      '--ink-dim': '#917f86',
      '--orchid': '#9d75ff',
      '--orchid-soft': '#ffa1c9',
      '--orchid-deep': '#341a5c',
      '--blood-accent': '#ff5630',
      '--hairline': 'rgba(255, 198, 160, 0.16)',
      '--hairline-strong': 'rgba(255, 130, 72, 0.36)',
      '--hairline-solar': 'rgba(13, 6, 4, 0.24)',
      '--font-display': "'Archivo Black', 'Unbounded', system-ui, sans-serif",
      '--font-body': "'Golos Text', system-ui, sans-serif",
      '--font-mono': "'Azeret Mono', ui-monospace, SFMono-Regular, monospace",
      '--font-serif': "'Cormorant Garamond', Georgia, serif",
      '--band-blood': 'linear-gradient(180deg, #09080b 0%, #120c0e 50%, #08070a 100%)',
      '--band-projects': '#09080b',
      '--band-creator': 'linear-gradient(180deg, #0b0809 0%, #120c0c 52%, #070608 100%)',
      '--band-creator-deck': '#120d10',
      '--band-socials': '#08070a',
      '--header-hero-bg': 'rgba(9, 8, 11, 0.6)',
      '--header-hero-border': 'rgba(255, 154, 92, 0.18)',
      '--header-scrolled-bg': 'rgba(9, 8, 11, 0.88)',
      '--preloader-bg': '#09080b',
      '--preloader-ink': '#ffffff',
      '--preloader-accent': '#ff6f2b',
      '--preloader-accent-2': '#9d75ff',
    },
  },
];

export const THEME_MAP: Record<ThemeId, ThemeConfig> = Object.fromEntries(
  THEMES.map((t) => [t.id, t])
) as Record<ThemeId, ThemeConfig>;

export function resolveThemeFromPath(pathname: string): ThemeId | null {
  const clean = pathname.replace(/\/+$/, '').replace(/^\/+/, '').toLowerCase();
  if (!clean || clean === 'index.html') return null;
  const firstSegment = clean.split('/')[0];
  if (firstSegment in THEME_MAP) {
    return firstSegment as ThemeId;
  }
  return null;
}

export function pickRandomTheme(exclude?: ThemeId): ThemeConfig {
  let prev: ThemeId | undefined = exclude;
  if (!prev) {
    try {
      const stored = window.sessionStorage.getItem(LAST_RANDOM_KEY) as ThemeId | null;
      if (stored && stored in THEME_MAP) prev = stored;
    } catch {
      // ignore storage errors
    }
  }
  const pool = prev && THEMES.length > 1 ? THEMES.filter((t) => t.id !== prev) : THEMES;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  try {
    window.sessionStorage.setItem(LAST_RANDOM_KEY, picked.id);
  } catch {
    // ignore storage errors
  }
  return picked;
}

export function getInitialTheme(): { theme: ThemeConfig; isExplicitRoute: boolean } {
  if (typeof window === 'undefined') {
    return { theme: THEMES[0], isExplicitRoute: false };
  }
  const pathTheme = resolveThemeFromPath(window.location.pathname);
  if (pathTheme) {
    return { theme: THEME_MAP[pathTheme], isExplicitRoute: true };
  }
  // Support build-time attribute injected into dist/<slug>/index.html
  const docTheme = document.documentElement.getAttribute('data-initial-theme') as ThemeId | null;
  if (docTheme && docTheme in THEME_MAP) {
    return { theme: THEME_MAP[docTheme], isExplicitRoute: true };
  }
  return { theme: pickRandomTheme(), isExplicitRoute: false };
}

export function applyThemeToDocument(theme: ThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.setAttribute('data-theme-mode', theme.mode);
  root.style.colorScheme = theme.mode;

  for (const [key, val] of Object.entries(theme.vars)) {
    root.style.setProperty(key, val);
  }

  document.title = `Swapnil — pnil.me · ${theme.name}`;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.metaThemeColor);
  }

  if (theme.fontsUrl) {
    const linkId = `theme-font-${theme.id}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = theme.fontsUrl;
      document.head.appendChild(link);
    }
  }
}

export type ThemeId = 'horizon' | 'smudge' | 'specimen' | 'cyanotype';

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
  /** Representative 3-swatch accent pair for the brand mark */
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
  }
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

export function getInitialTheme(): ThemeConfig {
  if (typeof window === 'undefined') {
    return THEME_MAP.horizon;
  }
  const pathTheme = resolveThemeFromPath(window.location.pathname);
  if (pathTheme) {
    return THEME_MAP[pathTheme];
  }
  // Support build-time attributes injected into dist/<slug>/index.html.
  const docTheme = document.documentElement.getAttribute('data-initial-theme') as ThemeId | null;
  if (docTheme && docTheme in THEME_MAP) {
    return THEME_MAP[docTheme];
  }
  return THEME_MAP.horizon;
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

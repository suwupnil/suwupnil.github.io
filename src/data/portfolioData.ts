export interface ProfileData {
  name: string;
  handle: string;
  email: string;
  domain: string;
  location: string;
  publicRepos: number;
  followers: number;
  following: number;
  avatarUrl: string;
  githubUrl: string;
}

export interface BloodLanguageInfo {
  name: string;
  creator: string;
  repoUrl: string;
  pinnedVersion: string;
  status: string;
  summary: string;
  traits: string[];
}

export interface BloodBenchmarkBar {
  label: string;
  timeSec: number;
  displayTime: string;
  sizeLabel: string;
  accent?: boolean;
}

export interface BloodRewrite {
  id: 'bld' | 'bloodtree';
  index: string;
  name: string;
  tagline: string;
  description: string;
  repoUrl: string;
  liveUrl?: string;
  liveLabel?: string;
  version: string;
  stars: number;
  license: string;
  brewCmd: string;
  stackLabel: string;
  metrics: Array<{ label: string; value: string }>;
  benchmarkNote: string;
  benchmarks: BloodBenchmarkBar[];
  highlights: string[];
}

export interface HexSwatch {
  hex: string;
  role: string;
}

export interface ShortcutToken {
  prefix: string;
  target: string;
}

export interface SelectedProject {
  id:
    | 'sidnorez'
    | 'moonphase'
    | 'call-jadu'
    | 'dynamic-home'
    | 'athena-bug-bounty'
    | 'yt-chat-to-video-gui';
  index: string;
  name: string;
  repoName: string;
  subtitle: string;
  description: string;
  primaryUrl: string;
  primaryLabel: string;
  repoUrl: string;
  liveUrl?: string;
  liveLabel?: string;
  stars: number;
  license?: string;
  stack: string;
  category: string;
  specs: string[];
  swatches?: HexSwatch[];
  shortcuts?: ShortcutToken[];
  hasSynthKeys?: boolean;
  bridgeLabel?: string;
  bridgeHref?: string;
}

export interface CreatorStat {
  value: string;
  label: string;
  detail: string;
  isText?: boolean;
}

export interface CreatorData {
  subscribers: string;
  creators: string;
  suite: string;
  roles: string[];
  stats: CreatorStat[];
  bridgeCopy: string;
  bridgeRepoUrl: string;
  bridgeRepoName: string;
}

export const PROFILE: ProfileData = {
  name: 'Swapnil',
  handle: 'suwupnil',
  email: 'sw@pnil.me',
  domain: 'pnil.me',
  location: 'India',
  publicRepos: 29,
  followers: 27,
  following: 29,
  avatarUrl: 'https://avatars.githubusercontent.com/u/90128544?v=4',
  githubUrl: 'https://github.com/suwupnil',
};

export const BLOOD_LANGUAGE: BloodLanguageInfo = {
  name: 'Blood',
  creator: 'Anomaly (OpenCode team)',
  repoUrl: 'https://github.com/anomalyco/blood',
  pinnedVersion: 'v0.0.22',
  status: 'Pre-alpha',
  summary:
    'Features compile-time memory ownership without lifetime annotations, typed effects, native and WebAssembly compilation, and no garbage collector.',
  traits: [
    'Compile-time ownership',
    'Native + WASM',
    'Typed effects',
    'No GC pause',
  ],
};

export const BLOOD_REWRITES: BloodRewrite[] = [
  {
    id: 'bld',
    index: '01',
    name: 'bld',
    tagline: 'Minimal macOS archiver & Metal blood-tank treemap',
    description:
      'Written in Blood v0.0.22 with AppKit and Metal shaders, linking only macOS system libarchive and libcompression. Ships a marbled GPU-instanced treemap with cursor wake and Reduce Motion support.',
    repoUrl: 'https://github.com/suwupnil/bld',
    liveUrl: 'https://bldzip.web.app',
    liveLabel: 'bldzip.web.app',
    version: 'v0.1.0',
    stars: 2,
    license: 'MIT',
    brewCmd: 'brew install suwupnil/tap/bld',
    stackLabel: 'Blood v0.0.22 · AppKit / Obj-C / C · Metal',
    metrics: [
      { label: 'CLI binary', value: '317.4 KB' },
      { label: 'GUI / .app', value: '493.6 / 908 KB' },
      { label: 'vs Keka', value: '3.3× faster' },
      { label: 'Crypto', value: 'AES-256' },
    ],
    benchmarkNote: '390 MB folder at max compression (~3% larger output)',
    benchmarks: [
      {
        label: 'bld',
        timeSec: 24.27,
        displayTime: '24.27 s',
        sizeLabel: '132 MB',
        accent: true,
      },
      {
        label: 'Keka',
        timeSec: 80.03,
        displayTime: '1:20.03',
        sizeLabel: '128 MB',
      },
    ],
    highlights: [
      'Real WinZip AES-256 .zip',
      'Fail-closed crypto (no ZipCrypto downgrade)',
      'Zip-Slip path guard',
      'Zero bundled codecs or Homebrew runtime dylibs',
    ],
  },
  {
    id: 'bloodtree',
    index: '02',
    name: 'bloodtree',
    tagline: 'Drop-in pure Blood rewrite of Homebrew tree',
    description:
      '100% pure Blood v0.0.22 — zero .c files, zero unsafe blocks, zero external dependencies, dynamically linked only against libc. Verified byte-for-byte against Homebrew tree v2.3.2.',
    repoUrl: 'https://github.com/suwupnil/bloodtree',
    version: 'v0.1.0',
    stars: 1,
    license: 'MIT',
    brewCmd: 'brew install suwupnil/tap/bloodtree',
    stackLabel: '100% pure Blood v0.0.22 · libc only',
    metrics: [
      { label: 'Parity tests', value: '82 / 82' },
      { label: 'Speedup', value: '1.04×–2.85×' },
      { label: 'Release size', value: '375 KB' },
      { label: '-Oz size', value: '~261 KB' },
    ],
    benchmarkNote: 'Warm-cache arm64 M3 · 28k dirs / 226k files (-a)',
    benchmarks: [
      {
        label: 'bloodtree',
        timeSec: 2.16,
        displayTime: '2.16 s',
        sizeLabel: '2.85× faster',
        accent: true,
      },
      {
        label: 'tree v2.3.2',
        timeSec: 6.15,
        displayTime: '6.15 s',
        sizeLabel: 'baseline',
      },
    ],
    highlights: [
      'Plain, JSON, XML, HTML & OSC 8 hyperlinks',
      '.gitignore, .info & all 17 charsets',
      'TREE_COLORS, LS_COLORS & NO_COLOR parity',
      'Zero .c files & zero unsafe blocks',
    ],
  },
];

export const SELECTED_PROJECTS: SelectedProject[] = [
  {
    id: 'sidnorez',
    index: '01',
    name: 'sidnorez',
    repoName: 'zeron-dc-bot',
    subtitle: 'Rust AI OS, Discord bridge & Streamable HTTP MCP server',
    description:
      'Single Rust crate (name = "sidnorez") paired with a Cloudflare Worker Quick Tunnel bridge (cloudflare/) and Magpie agent layer (magpie/). Its built-in /mcp endpoint (DiscordControlServer via rmcp 3.12.0) is a deeply featured Discord MCP server for AI agents — exposing Components V2 cards, blocking interactive modal forms, and explicit [Approve]/[Deny] action gating.',
    primaryUrl: 'https://github.com/suwupnil/zeron-dc-bot',
    primaryLabel: 'GitHub',
    repoUrl: 'https://github.com/suwupnil/zeron-dc-bot',
    stars: 1,
    license: 'MIT',
    stack: 'Rust · rmcp 3.12.0 · serenity 0.12 · axum 0.8.9 · rusqlite FTS5',
    category: 'AI Systems / MCP',
    specs: [
      '/mcp Streamable HTTP',
      'Components V2 cards',
      'Blocking modal forms',
      '/crabs (up to 10 subagents)',
      '/browser Chromium Activity',
      '/dashboard WS SPA',
    ],
  },
  {
    id: 'moonphase',
    index: '02',
    name: 'moonphase',
    repoName: 'moonphase',
    subtitle: '532-line WGSL lunar shader & dark theme for Ultracord',
    description:
      'Animated dark space theme with an embedded @shader background WGSL shader for Ultracord (community theme catalog for Sunbird / Discord Phoenix). Renders the real-time astronomical lunar phase using SYNODIC_MONTH = 29.53058867, 3D procedural craters, earthshine, corona glow, 3-octave FBM Milky Way dust lanes, mouse parallax, and 16 @param controls.',
    primaryUrl:
      'https://github.com/suwupnil/moonphase/blob/main/themes/moonphase/moonphase.theme.css',
    primaryLabel: 'moonphase.theme.css',
    repoUrl: 'https://github.com/suwupnil/moonphase',
    liveUrl: 'https://ultracord.dev/theme.html?name=moonphase',
    liveLabel: 'ultracord.dev',
    stars: 0,
    license: 'GPL-3.0',
    stack: 'WGSL · CSS · Ultracord / Sunbird',
    category: 'Shaders / Themes',
    specs: [
      'SYNODIC_MONTH 29.53058867',
      '532-line @shader background',
      '3D craters & earthshine',
      '3-octave FBM Milky Way',
      '16 @param controls',
    ],
    swatches: [
      { hex: '#06080f', role: 'Sky Zenith' },
      { hex: '#0c111d', role: 'Sky Horizon' },
      { hex: '#9bb8ff', role: 'Lunar Accent' },
      { hex: '#f5daab', role: 'Milky Way' },
      { hex: '#f0f4fc', role: 'Primary Ink' },
      { hex: '#9ca9c6', role: 'Muted Ink' },
    ],
  },
  {
    id: 'call-jadu',
    index: '03',
    name: 'Call-Jadu',
    repoName: 'Call-Jadu',
    subtitle: 'Retro sci-fi CRT uplink inspired by Koi... Mil Gaya',
    description:
      'Playful nostalgic web uplink featuring a canvas-generated radial SVG feDisplacementMap fisheye CRT bezel, animated orbit UI, and playable B · C · F · E synth easter eggs (bcfe triggers max mode; bcfebcfebcfe unlocks 20 s ultra mode).',
    primaryUrl: 'https://github.com/suwupnil/Call-Jadu',
    primaryLabel: 'GitHub',
    repoUrl: 'https://github.com/suwupnil/Call-Jadu',
    liveUrl: 'https://call-jadu.web.app',
    liveLabel: 'call-jadu.web.app',
    stars: 3,
    stack: 'CSS · JavaScript · SVG feDisplacementMap',
    category: 'Creative Web',
    specs: ['CRT fisheye filter', 'Orbit UI', 'bcfe synth easter egg'],
    hasSynthKeys: true,
  },
  {
    id: 'dynamic-home',
    index: '04',
    name: 'Dynamic-Home',
    repoName: 'Dynamic-Home',
    subtitle: 'Re-imagined Chrome new-tab dashboard ("SWOOGLE")',
    description:
      'Custom browser start page with analog and digital clocks, en-IN Web Speech API voice search, clipboard paste, quick-launch grid, built-in calculator, matrix-based chemical equation balancer, and prefix search shortcuts.',
    primaryUrl: 'https://github.com/suwupnil/Dynamic-Home',
    primaryLabel: 'GitHub',
    repoUrl: 'https://github.com/suwupnil/Dynamic-Home',
    liveUrl: 'https://suwupnil.github.io/Dynamic-Home',
    liveLabel: 'Live site',
    stars: 1,
    stack: 'JavaScript · Web Speech API · CSS · HTML',
    category: 'Browser Utility',
    specs: ['en-IN voice search', 'Calculator', 'Matrix equation balancer'],
    shortcuts: [
      { prefix: '/c', target: 'CodePen' },
      { prefix: '/y', target: 'YouTube' },
      { prefix: '/m', target: 'Minecraft Wiki' },
      { prefix: '/s', target: 'Spotify' },
      { prefix: '/w', target: 'Wikipedia' },
    ],
  },
  {
    id: 'athena-bug-bounty',
    index: '05',
    name: 'athena-bug-bounty',
    repoName: 'athena-bug-bounty',
    subtitle: 'Authorized proctoring security research (practice contests)',
    description:
      'Security analysis conducted for the Newton School / Rishihood University Athena–Heimdall Bug Bounty hackathon on practice contests only. Documents macOS Electron proctoring architecture (Athena v1.1.12 + Heimdall v1.2.8 NE proxy com.newton.heimdall.helper.proxy) using Swift Accessibility and Vision OCR tooling.',
    primaryUrl: 'https://github.com/suwupnil/athena-bug-bounty',
    primaryLabel: 'GitHub',
    repoUrl: 'https://github.com/suwupnil/athena-bug-bounty',
    stars: 0,
    stack: 'Python · Swift · JavaScript · Shell',
    category: 'Security Research',
    specs: [
      'Athena v1.1.12',
      'Heimdall v1.2.8',
      'ax_dump.swift + ocr.swift',
      'mode=report findings',
      '403 E1528 NE proxy gate',
      'Unsigned additive telemetry',
      'HEIMDALL_PEER_CHECK_MODE default',
    ],
  },
  {
    id: 'yt-chat-to-video-gui',
    index: '06',
    name: 'yt-chat-to-video-GUI',
    repoName: 'yt-chat-to-video-GUI',
    subtitle: 'YouTube live chat to transparent ProRes 4444 overlays',
    description:
      'Python/FFmpeg desktop app (fork of koshkokoshka/yt-chat-to-video) rendering YouTube live chat straight from a URL with hardware-accelerated prores_videotoolbox alpha export, 60 fps and fractional FPS, role styling, avatar/emoji caching, and EDL timeline sync for editors.',
    primaryUrl: 'https://github.com/suwupnil/yt-chat-to-video-GUI',
    primaryLabel: 'GitHub',
    repoUrl: 'https://github.com/suwupnil/yt-chat-to-video-GUI',
    stars: 4,
    stack: 'Python · FFmpeg · VideoToolbox · customtkinter',
    category: 'Creator Tooling',
    specs: ['ProRes 4444 alpha', '60 fps & fractional FPS', 'Role styling', 'EDL sync'],
    bridgeLabel: 'Engineered for the editing suite below',
    bridgeHref: '#craft',
  },
];

export const CREATOR_DATA: CreatorData = {
  subscribers: '120,000+',
  creators: '10+',
  suite: 'DaVinci Resolve',
  roles: ['Video Editor', 'Social Media Manager', 'Content Strategist'],
  stats: [
    {
      value: '120,000+',
      label: 'Subscribers grown',
      detail: 'Audience built across managed channels',
    },
    {
      value: '10+',
      label: 'Creators guided',
      detail: 'Strategy, pacing, retention & packaging',
    },
    {
      value: 'DaVinci Resolve',
      label: 'Primary suite',
      detail: 'Offline edit, color grade, Fusion & delivery',
      isText: true,
    },
  ],
  bridgeCopy:
    'Tired of clunky browser captures and broken alpha channels while cutting livestreams, I built yt-chat-to-video-GUI to output hardware-accelerated 60 fps ProRes 4444 overlays with EDL timeline sync straight into DaVinci Resolve.',
  bridgeRepoUrl: 'https://github.com/suwupnil/yt-chat-to-video-GUI',
  bridgeRepoName: 'yt-chat-to-video-GUI',
};

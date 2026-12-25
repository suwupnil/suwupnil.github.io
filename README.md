# pnil.me — Swapnil (`suwupnil`)

Split-horizon WebGPU portfolio rebuilt from scratch with React 19, TypeScript, Vite, Framer Motion, Lenis, and procedural WGSL / GLSL ES 3.00 shaders.

## Highlights

- **Split-Horizon Shader Stage (`src/shaders/`)** — genuine WebGPU (WGSL) renderer with full-parity WebGL2 (GLSL ES 3.00) and Canvas2D fallbacks: 3D ray-sphere ringed planet, Cassini & Encke gaps, 4×4 Bayer halftone dot-screen dithering, domain-warped FBM orchid nebula, star flare impulse, and procedural film grain.
- **Kinetic Loading Morph (`PreloaderMorph.tsx`)** — ≥2.3s `pnil.me` horizon charge morphing into `me: Swapnil` and `contact: sw@pnil.me`.
- **Blood Rewrites** — showcases [`bld`](https://github.com/suwupnil/bld) and [`bloodtree`](https://github.com/suwupnil/bloodtree) written in `anomalyco/blood` (`v0.0.22`).
- **Selected Engineering Works** — [`sidnorez` (`zeron-dc-bot`)](https://github.com/suwupnil/zeron-dc-bot) with interactive Discord MCP modal preview, [`moonphase`](https://ultracord.dev/theme.html?name=moonphase) with live astronomical lunar phase canvas, [`Call-Jadu`](https://github.com/suwupnil/Call-Jadu) (with playable `B · C · F · E` synth keys), [`Dynamic-Home`](https://github.com/suwupnil/Dynamic-Home), [`athena-bug-bounty`](https://github.com/suwupnil/athena-bug-bounty), and [`yt-chat-to-video-GUI`](https://github.com/suwupnil/yt-chat-to-video-GUI).
- **Motion & Growth** — DaVinci Resolve-inspired scroll-scrubbed playhead timeline (`120,000+` subscribers, `10+` creators, Content Strategist).
- **Socials (`suwupnil`)** — clean hairline index with subtle hover `uwu` micro-interactions across all 9 handles.

## Development

```bash
npm ci
npm run dev
npm run typecheck
npm run build
```

Deployed automatically to **`pnil.me`** via GitHub Pages (`.github/workflows/deploy.yml`) on push to `main`.

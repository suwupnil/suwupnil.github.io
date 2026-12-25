import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { THEMES } from './src/data/themes';

function staticThemeRoutesPlugin(): Plugin {
  return {
    name: 'pnil-static-theme-routes',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const baseHtmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(baseHtmlPath)) return;
      const baseHtml = fs.readFileSync(baseHtmlPath, 'utf-8');

      for (const theme of THEMES) {
        const fontTag = theme.fontsUrl
          ? `\n    <link id="theme-font-${theme.id}" href="${theme.fontsUrl}" rel="stylesheet" />`
          : '';
        const bg = theme.vars['--bg-void'] ?? '#060307';
        const html = baseHtml
          .replace(
            '<html lang="en">',
            `<html lang="en" data-initial-theme="${theme.id}" data-theme="${theme.id}" data-theme-mode="${theme.mode}" style="background:${bg};color-scheme:${theme.mode}">`
          )
          .replace(
            /<title>.*?<\/title>/,
            `<title>Swapnil — pnil.me · ${theme.name}</title>`
          )
          .replace(
            /<meta name="theme-color" content="[^"]*" \/>/,
            `<meta name="theme-color" content="${theme.metaThemeColor}" />`
          )
          .replace(
            /<meta property="og:title" content="[^"]*" \/>/,
            `<meta property="og:title" content="Swapnil — pnil.me · ${theme.name}" />`
          )
          .replace(
            /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
            `<meta property="og:description" content="${theme.tagline} — portfolio of Swapnil (suwupnil)." />`
          )
          .replace(
            /<meta property="og:url" content="[^"]*" \/>/,
            `<meta property="og:url" content="https://pnil.me/${theme.slug}" />`
          )
          .replace('</head>', `${fontTag}\n  </head>`);

        const routeDir = path.join(distDir, theme.slug);
        fs.mkdirSync(routeDir, { recursive: true });
        fs.writeFileSync(path.join(routeDir, 'index.html'), html, 'utf-8');
      }

      // GitHub Pages SPA fallback safety net
      fs.writeFileSync(path.join(distDir, '404.html'), baseHtml, 'utf-8');
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), staticThemeRoutesPlugin()],
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
  },
});

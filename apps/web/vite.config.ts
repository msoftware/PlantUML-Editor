import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pk = (n: string) => fileURLToPath(new URL(`../../packages/${n}/src/index.ts`, import.meta.url));
const engineVersion = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../node_modules/@plantuml/core/package.json', import.meta.url)), 'utf8'),
).version as string;

const appVersion = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'))
  .version as string;

export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    {
      // Version der App im HTML-Titel (Browser-Tab, Verlauf, Lesezeichen)
      name: 'puml-title-version',
      transformIndexHtml: (html: string) =>
        html.replace(/<title>[^<]*<\/title>/, `<title>PlantUML Editor ${appVersion}</title>`),
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'PlantUML Editor',
        short_name: 'PlantUML',
        description: 'Grafischer Editor für PlantUML-Diagramme',
        theme_color: '#2f6fed',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: './',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // NF-40: Die Engine wird im Hintergrund vorab zwischengespeichert, damit die App danach offline läuft.
        // Der Start der Oberfläche hängt davon nicht ab (NF-07): die Engine wird erst beim ersten Rendern geladen.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // frame.html der Engine ist eine eigene Seite und darf nicht auf index.html zurückfallen
        navigateFallbackDenylist: [/\/engine\//],
      },
    }),
  ],
  define: { __ENGINE_VERSION__: JSON.stringify(engineVersion), __APP_VERSION__: JSON.stringify(appVersion) },
  resolve: {
    alias: {
      '@puml/core-parser': pk('core-parser'),
      '@puml/core-model': pk('core-model'),
      '@puml/core-edit': pk('core-edit'),
      '@puml/mapping': pk('mapping'),
      '@puml/renderer': pk('renderer'),
      '@puml/lang-plantuml': pk('lang-plantuml'),
      '@puml/ui': pk('ui'),
    },
  },
  server: { port: 5173, strictPort: false },
  build: { target: 'es2022', sourcemap: true },
  test: undefined,
} as never);

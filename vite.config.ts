import { defineConfig, lazyPlugins } from 'vite-plus';
// import basicSsl from '@vitejs/plugin-basic-ssl'
import solid from 'vite-plugin-solid';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('./package.json', 'utf-8')) as { version: string };

// GitHub Pages serves the app from a subpath, but preview deploys (Surge) serve it
// from the domain root, so allow the base to be overridden at build time.
const base = process.env.BASE_PATH ?? '/linkedinsnap/';

export default defineConfig({
  fmt: { singleQuote: true },
  lint: {
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
    options: { typeAware: true, typeCheck: true },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: lazyPlugins(() => [
    // basicSsl(), // For local development with HTTPS, can be removed for production
    solid(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'LinkedInSnap',
        short_name: 'LISnap',
        description: 'Quickly share your LinkedIn profile and take selfies',
        theme_color: '#0072b1',
        background_color: '#0072b1',
        display: 'standalone',
        scope: base,
        start_url: base,
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ]),
  base,
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        manifest: false,
        includeAssets: [
          'apple-touch-icon.png',
          'favicon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'manifest.json',
          'assets/icons/splash-iphone-1170x2532.png',
        ],
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,json}'],
          globIgnores: ['**/DEVIC-Wealth-PWA.zip', '**/assets/aistudio/**', '**/_worker.js'],
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                url.hostname.includes('script.google.com') ||
                url.hostname.includes('script.googleusercontent.com') ||
                url.hostname.includes('docs.google.com') ||
                url.hostname.includes('generativelanguage.googleapis.com') ||
                url.hostname.includes('api.openai.com') ||
                url.hostname.includes('api.anthropic.com') ||
                url.hostname.includes('api.deepseek.com') ||
                url.hostname.includes('api.groq.com') ||
                url.hostname.includes('api.cerebras.ai') ||
                url.hostname.includes('openrouter.ai') ||
                url.hostname.includes('api.mistral.ai') ||
                url.hostname.includes('integrate.api.nvidia.com') ||
                url.hostname.includes('api.x.ai') ||
                url.hostname.includes('api.together.xyz') ||
                url.hostname.includes('vps.com.vn') ||
                url.hostname.includes('tcbs.com.vn') ||
                url.hostname.includes('vndirect.com.vn') ||
                url.hostname.includes('dnse.com.vn') ||
                url.hostname.includes('allorigins.win') ||
                url.hostname.includes('corsproxy.io') ||
                url.hostname === 'localhost' ||
                url.hostname === '127.0.0.1' ||
                url.hostname.endsWith('.local') ||
                /^192\.168\./.test(url.hostname) ||
                /^10\./.test(url.hostname) ||
                /^172\.(1[6-9]|2\d|3[01])\./.test(url.hostname) ||
                url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'devic-google-fonts-v1',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

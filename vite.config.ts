// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

function resolveBuildCommit(): string | null {
  const fromEnv =
    process.env.COACHCHCH_BUILD_COMMIT ??
    process.env.WORKERS_CI_COMMIT_SHA ??
    process.env.CF_PAGES_COMMIT_SHA ??
    process.env.GITHUB_SHA;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim().slice(0, 7);
  }
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
    return sha ? sha.slice(0, 7) : null;
  } catch {
    return null;
  }
}

const APP_VERSION = process.env.COACHCHCH_BUILD_VERSION?.trim() || pkg.version;
const APP_COMMIT = resolveBuildCommit();
const BUILT_AT = new Date().toISOString();

function versionManifestPlugin(): Plugin {
  const payload = `${JSON.stringify(
    {
      version: APP_VERSION,
      builtAt: BUILT_AT,
      commit: APP_COMMIT,
    },
    null,
    2,
  )}\n`;

  const serveManifest = (
    req: { url?: string },
    res: { setHeader: (k: string, v: string) => void; end: (body: string) => void },
    next: () => void,
  ) => {
    const pathname = (req.url ?? '').split('?')[0];
    if (pathname === '/version.json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(payload);
      return;
    }
    next();
  };

  return {
    name: 'coachchch-version-manifest',
    configureServer(server) {
      server.middlewares.use(serveManifest);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveManifest);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_COMMIT__: JSON.stringify(APP_COMMIT ?? ''),
  },
  plugins: [
    versionManifestPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'coachchch',
        short_name: 'coachchch',
        description: 'Local-first training log for personal trainers',
        lang: 'zh-TW',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        theme_color: '#26343c',
        background_color: '#26343c',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,json}'],
        globIgnores: ['**/version.json'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/version\.json$/],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler|wouter)\// },
            {
              name: 'vendor-data',
              test: /node_modules\/(dexie|dexie-react-hooks|zod)\/|src\/zod-csp\.ts$/,
            },
            { name: 'vendor-ui', test: /node_modules\/@radix-ui\// },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/domain/**/*.ts',
        'src/storage/**/*.ts',
        'src/pwa/persist.ts',
        'src/pwa/platform.ts',
        'src/pwa/sw-update.ts',
        'src/pwa/theme.ts',
        'src/pwa/version.ts',
      ],
      exclude: [
        '**/*.test.ts',
        'src/domain/test-fixtures.ts',
        'src/storage/test-helpers.ts',
        'src/**/index.ts',
      ],
      thresholds: {
        'src/domain/**': { lines: 100, branches: 100, functions: 100, statements: 100 },
        'src/storage/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
      },
    },
  },
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Chromium E2E tests for Settings "Check for updates" with a real Service Worker and /version.json.
// Fictional data only.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const REPO_ROOT = process.cwd();
const CURRENT_DIST = path.join(REPO_ROOT, 'dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

interface SwitchableServer {
  baseUrl: string;
  setRoot: (dir: string) => void;
  close: () => Promise<void>;
}

async function startSwitchableDistServer(initialRoot: string): Promise<SwitchableServer> {
  let root = initialRoot;

  const server = http.createServer((req, res) => {
    const pathname = (req.url ?? '/').split('?')[0] ?? '/';
    let filePath = path.join(root, pathname === '/' ? 'index.html' : pathname);
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      filePath = path.join(root, 'index.html');
    }
    const headers: Record<string, string> = {
      'Content-Type': MIME[path.extname(filePath)] ?? 'application/octet-stream',
    };
    if (pathname === '/version.json' || pathname === '/sw.js') {
      headers['Cache-Control'] = 'no-store';
    }
    res.writeHead(200, headers);
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind E2E server');

  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    setRoot: (dir: string) => {
      root = dir;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('emits /version.json excluded from Workbox precache, checks updates with real SW, handles offline, and auto-updates to deployed version', async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Real Service Worker update E2E runs on Chromium',
  );
  test.setTimeout(90_000);

  // 1. Verify build artifact /version.json and confirm dist/sw.js does NOT precache version.json
  const versionPath = path.join(CURRENT_DIST, 'version.json');
  expect(existsSync(versionPath)).toBe(true);
  const currentManifest = JSON.parse(readFileSync(versionPath, 'utf8')) as {
    version: string;
    builtAt: string;
    commit: string | null;
  };
  expect(currentManifest.version).toMatch(/^\d+\.\d+\.\d+/);
  expect(typeof currentManifest.builtAt).toBe('string');
  const swSource = readFileSync(path.join(CURRENT_DIST, 'sw.js'), 'utf8');
  expect(swSource).not.toContain('version.json');

  // Build an isolated newer version (0.1.1) in os.tmpdir() without touching package.json
  const nextDist = mkdtempSync(path.join(tmpdir(), 'coachchch-next-dist-'));
  const srv = await startSwitchableDistServer(CURRENT_DIST);
  const ctx = await browser.newContext({ locale: 'zh-TW' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });

  try {
    execFileSync('npx', ['vite', 'build', '--outDir', nextDist], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        COACHCHCH_BUILD_VERSION: '0.1.1',
        COACHCHCH_BUILD_COMMIT: 'e2enext',
      },
      stdio: 'pipe',
    });

    const page = await ctx.newPage();
    await page.goto(srv.baseUrl);
    await page.getByRole('button', { name: '開始使用' }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    // Ensure real SW is active and controlling the page
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    // Navigate to Settings and verify displayed version + commit short SHA
    await page.getByRole('link', { name: '設定', exact: true }).click();
    await expect(page.getByRole('heading', { name: '裝置狀態與關於' })).toBeVisible();
    const expectedCurrentLabel = currentManifest.commit
      ? `coachchch v${currentManifest.version} (${currentManifest.commit})`
      : `coachchch v${currentManifest.version}`;
    await expect(page.getByText(expectedCurrentLabel)).toBeVisible();

    // 2. Up-to-date check
    const checkBtn = page.getByRole('button', { name: '檢查更新' });
    await checkBtn.click();
    await expect(page.getByText(`目前已是最新版本 v${currentManifest.version}`)).toBeVisible();

    // 3. Offline guard disables button and shows hint
    await ctx.setOffline(true);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      window.dispatchEvent(new Event('offline'));
    });
    await expect(checkBtn).toBeDisabled();
    await expect(page.getByText('請連上網路後再檢查')).toBeVisible();

    await ctx.setOffline(false);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      window.dispatchEvent(new Event('online'));
    });
    await expect(checkBtn).toBeEnabled();

    // 4. Deploy newer build (0.1.1 / e2enext), click Check for updates -> auto-updates & reloads
    srv.setRoot(nextDist);
    await Promise.all([page.waitForNavigation({ timeout: 30_000 }), checkBtn.click()]);

    // After reload on /settings, the new version & commit are live
    await expect(page.getByRole('heading', { name: '裝置狀態與關於' })).toBeVisible();
    await expect(page.getByText('coachchch v0.1.1 (e2enext)')).toBeVisible();

    // Clicking Check for updates again confirms the new version is now up-to-date
    await page.getByRole('button', { name: '檢查更新' }).click();
    await expect(page.getByText('目前已是最新版本 v0.1.1')).toBeVisible();
  } finally {
    await ctx.close();
    await srv.close();
    rmSync(nextDist, { recursive: true, force: true });
  }
});

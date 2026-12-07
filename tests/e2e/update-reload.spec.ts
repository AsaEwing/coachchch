// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Chromium E2E tests verifying "Settings -> Check for updates" never leaves a blank screen across
// same-Dexie-version updates, cross-Dexie-version (v1 -> v2) updates, and multi-tab blocked upgrades.
// Fictional data only.
import { execFileSync, execSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const REPO_ROOT = process.cwd();
const CURRENT_DIST = path.join(REPO_ROOT, 'dist');
// PR #10 commit: last release before PR #11 (Dexie v1, schema v3, has Settings "Check for updates")
const PRE_DEXIE_V2_REF = 'eabfc3f';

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

function buildRefDist(ref: string): string {
  const safe = ref.replace(/[^a-zA-Z0-9._-]/g, '_');
  const workDir = path.join(tmpdir(), `coachchch-update-repro-${safe}`);
  const distDir = path.join(workDir, 'dist');
  if (existsSync(path.join(distDir, 'index.html'))) return distDir;

  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  execSync(`git archive ${ref} | tar -x -C ${workDir}`, { cwd: REPO_ROOT, stdio: 'pipe' });
  symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(workDir, 'node_modules'));
  execSync('npm run build', {
    cwd: workDir,
    env: { ...process.env, COACHCHCH_BUILD_COMMIT: ref.slice(0, 7) },
    stdio: 'pipe',
  });
  return distDir;
}

async function startSwitchableDistServer(initialRoot: string) {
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

test('same-Dexie-version update via Settings "Check for updates" renders cleanly without errors', async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Real Service Worker update E2E runs on Chromium',
  );
  test.setTimeout(90_000);

  const nextDist = mkdtempSync(path.join(tmpdir(), 'coachchch-same-dexie-next-'));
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
        COACHCHCH_BUILD_VERSION: '0.1.0',
        COACHCHCH_BUILD_COMMIT: 'hotfix1',
      },
      stdio: 'pipe',
    });

    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    await page.goto(srv.baseUrl);
    await page.getByLabel('怎麼稱呼你').fill('同版更新測試');
    await page.getByRole('button', { name: '開始使用' }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await page.getByRole('link', { name: '設定', exact: true }).click();
    await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

    // Deploy same-version hotfix build (same Dexie version 2, different commit & sw.js)
    srv.setRoot(nextDist);
    await Promise.all([
      page.waitForNavigation({ timeout: 30_000 }),
      page.getByRole('button', { name: '檢查更新' }).click(),
    ]);

    await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();
    await expect(page.getByText('coachchch v0.1.0 (hotfix1)')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // Verify original data still exists
    await page.getByRole('link', { name: '今天', exact: true }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
    await page.getByRole('link', { name: '課表', exact: true }).click();
    await page.getByRole('link', { name: '個人資料與匯出' }).click();
    await expect(page.getByRole('heading', { name: '同版更新測試', level: 2 })).toBeVisible();
  } finally {
    await ctx.close();
    await srv.close();
    rmSync(nextDist, { recursive: true, force: true });
  }
});

test('cross-Dexie-version (v1 -> v2) update via Settings "Check for updates" from eabfc3f renders cleanly', async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Real Service Worker update E2E runs on Chromium',
  );
  test.setTimeout(120_000);

  const oldDist = buildRefDist(PRE_DEXIE_V2_REF);
  const srv = await startSwitchableDistServer(oldDist);
  const ctx = await browser.newContext({ locale: 'zh-TW' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });

  try {
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    await page.goto(srv.baseUrl);
    await page.getByLabel('怎麼稱呼你').fill('跨版更新測試');
    await page.getByRole('button', { name: '開始使用' }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await page.getByRole('link', { name: '設定', exact: true }).click();
    await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();
    await expect(page.getByText(`coachchch v0.1.0 (${PRE_DEXIE_V2_REF})`)).toBeVisible();

    // Deploy current build (Dexie v2, schema v4)
    srv.setRoot(CURRENT_DIST);
    await Promise.all([
      page.waitForNavigation({ timeout: 30_000 }),
      page.getByRole('button', { name: '檢查更新' }).click(),
    ]);

    await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: '匯入文字紀錄' })).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // Verify original data survived Dexie v1 -> v2 upgrade
    await page.getByRole('link', { name: '課表', exact: true }).click();
    await page.getByRole('link', { name: '個人資料與匯出' }).click();
    await expect(page.getByRole('heading', { name: '跨版更新測試', level: 2 })).toBeVisible();
  } finally {
    await ctx.close();
    await srv.close();
  }
});

test('cross-Dexie-version (v1 -> v2) update with a second open tab shows blocked UI instead of blank screen', async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Real Service Worker update E2E runs on Chromium',
  );
  test.setTimeout(120_000);

  const oldDist = buildRefDist(PRE_DEXIE_V2_REF);
  const srv = await startSwitchableDistServer(oldDist);
  const ctx = await browser.newContext({ locale: 'zh-TW' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });

  try {
    const page1 = await ctx.newPage();
    const pageErrors: string[] = [];
    page1.on('pageerror', (e) => pageErrors.push(String(e)));

    await page1.goto(srv.baseUrl);
    await page1.getByLabel('怎麼稱呼你').fill('雙分頁升級測試');
    await page1.getByRole('button', { name: '開始使用' }).click();
    await expect(page1.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    await page1.evaluate(() => navigator.serviceWorker.ready);
    await page1.reload();
    await expect
      .poll(() => page1.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    // Open a second tab that holds an unclosed Dexie v1 connection (simulating a suspended/background tab)
    const page2 = await ctx.newPage();
    await page2.goto(srv.baseUrl);
    await expect(page2.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
    await page2.evaluate(async () => {
      // Hold a raw IDB v10 connection that ignores versionchange (simulating frozen iOS/Android background tab)
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('coachchch');
        req.onsuccess = () => {
          (window as unknown as { __heldDb?: IDBDatabase }).__heldDb = req.result;
          resolve();
        };
        req.onerror = () => reject(req.error);
      });
    });

    // Navigate Tab 1 to Settings and update to Dexie v2 build
    await page1.getByRole('link', { name: '設定', exact: true }).click();
    await expect(page1.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

    srv.setRoot(CURRENT_DIST);
    await Promise.all([
      page1.waitForNavigation({ timeout: 30_000 }),
      page1.getByRole('button', { name: '檢查更新' }).click(),
    ]);

    // Tab 1 MUST NOT show a blank screen: must show blocked explanation text (not empty background!)
    await expect(page1.getByRole('heading', { name: '請關閉其他 coachchch 分頁' })).toBeVisible({
      timeout: 10_000,
    });
    expect(pageErrors).toEqual([]);

    // Once Tab 2 closes, Tab 1 unblocks automatically and renders Settings
    await page2.close();
    await expect(page1.getByRole('heading', { name: '設定', level: 2 })).toBeVisible({
      timeout: 10_000,
    });
  } finally {
    await ctx.close();
    await srv.close();
  }
});

test('future native IndexedDB version (without kv.schemaVersion) shows "please update app" instead of crashing to blank screen', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  // Seed coachchch DB at IDB version 999 with an empty kv store (no kv.schemaVersion) from /version.json
  // so the first load of / exercises the native-version fallback guard cleanly without page errors.
  await page.goto('/version.json');
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('coachchch', 999);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains('kv')) {
          open.result.createObjectStore('kv', { keyPath: 'key' });
        }
      };
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
      open.onerror = () => reject(open.error);
    });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '請更新 App' })).toBeVisible();
  await expect(page.getByRole('button', { name: '更新並重新載入' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('stale lazy chunk failure auto-reloads once to recover, and falls back to ErrorBoundary with Reload button on repeated failure', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
  const page = await ctx.newPage();

  try {
    await page.goto('/');
    await page.getByLabel('怎麼稱呼你').fill('Chunk復原測試');
    await page.getByRole('button', { name: '開始使用' }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    // Simulate transient missing chunk once (404 text/html avoids WebKit MemoryCache replaying a 200 for the identical URL on reload;
    // in production, reloading fetches the new index.html with a new chunk hash)
    let intercepted = 0;
    await page.route('**/assets/SettingsPage-*.js', async (route) => {
      intercepted += 1;
      if (intercepted === 1) {
        await route.fulfill({
          status: 404,
          headers: { 'Cache-Control': 'no-store' },
          contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><html><body>not found</body></html>',
        });
        return;
      }
      await route.continue();
    });

    // First navigation hits stale chunk -> auto-reloads once -> SettingsPage loads cleanly!
    await Promise.all([
      page.waitForNavigation({ timeout: 15_000 }),
      page.getByRole('link', { name: '設定', exact: true }).click(),
    ]);
    await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

    // Now simulate persistent chunk failure on ExercisesPage -> must not loop forever, shows ErrorBoundary + Reload button
    await page.route('**/assets/ExercisesPage-*.js', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body>fallback</body></html>',
      });
    });

    await page.goto('/exercises');
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: '重新整理' })).toBeVisible();
  } finally {
    await ctx.close();
  }
});

test('slow/stalled IndexedDB open shows waiting status with guidance instead of an empty blank screen', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
    const origOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (args[0] === 'coachchch') {
        return new EventTarget() as unknown as IDBOpenDBRequest;
      }
      return origOpen.apply(this, args);
    };
  });

  await page.goto('/');
  // Even while waiting (before blocked fires), user must see visible status text & eventually guidance — never blank!
  await expect(page.getByRole('status').or(page.getByRole('alert')).first()).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByRole('button', { name: '重新整理' })).toBeVisible({ timeout: 10_000 });
});

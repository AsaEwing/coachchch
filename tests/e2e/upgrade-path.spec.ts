// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for solo stale-URL regression, self-repair, upgrade protection guards,
// and multi-version upgrade paths from previous releases. Fictional data only.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

/**
 * Parameterized baseline refs for upgrade-path verification.
 * Default: v0.1.0 release tag (schema v4, M13 solo/coach onboarding, prompt-mode SW).
 * Override via UPGRADE_BASE_REFS="v0.1.0,..." to test additional release baselines.
 */
const UPGRADE_BASE_REFS = (process.env.UPGRADE_BASE_REFS ?? 'v0.1.0')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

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

function buildRefDist(ref: string): string {
  const safe = ref.replace(/[^a-zA-Z0-9._-]/g, '_');
  const workDir = path.join(os.tmpdir(), `coachchch-upgrade-${safe}`);
  const distDir = path.join(workDir, 'dist');
  if (fs.existsSync(path.join(distDir, 'index.html'))) return distDir;

  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  execSync(`git archive ${ref} | tar -x -C ${workDir}`, { cwd: REPO_ROOT, stdio: 'pipe' });
  fs.symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(workDir, 'node_modules'));
  execSync('npm run build', { cwd: workDir, stdio: 'pipe' });
  return distDir;
}

async function startSwitchableServer(initialDir: string) {
  let activeDir = initialDir;
  let swSuffix = '';

  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
    let filePath = path.join(activeDir, urlPath === '/' ? 'index.html' : urlPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(activeDir, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    if (urlPath === '/sw.js' && swSuffix) {
      res.end(fs.readFileSync(filePath, 'utf8') + swSuffix);
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    setDir: (dir: string) => {
      activeDir = dir;
    },
    setSwSuffix: (suffix: string) => {
      swSuffix = suffix;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('re-onboarding in solo mode after clearing site data on a stale URL lands on Today home and self-repairs', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('舊測試員');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
  // Visit the profile route so we have a real /trainees/<old-uuid> URL to replay after clearing data
  await page.getByRole('link', { name: '課表', exact: true }).click();
  await page.getByRole('link', { name: '個人資料與匯出' }).click();
  await expect(page.getByRole('heading', { name: '舊測試員', level: 2 })).toBeVisible();
  const stalePath = new URL(page.url()).pathname;

  // Simulate Android Chrome clearing site data while the open tab stays on /trainees/<old-uuid>
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('coachchch');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });

  await page.goto(stalePath);
  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.getRegistration();
    }
  });
  await expect(page.getByRole('button', { name: '立即更新' })).toHaveCount(0);
  await page.getByLabel('怎麼稱呼你').fill('新測試員');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
  await expect(page.getByText('找不到這位學生。')).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/');

  // Solo self-repair: visiting a non-existent UUID redirects to existing self
  await page.goto('/trainees/01900000-0000-7000-8000-000000000000');
  await expect(page.getByRole('heading', { name: '新測試員', level: 2 })).toBeVisible();

  // Solo self-repair: when zero live trainees exist, show recreate form instead of "not found"
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('coachchch');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('trainees', 'readwrite');
        tx.objectStore('trainees').clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
      };
    });
  });
  await page.goto('/trainees/01900000-0000-7000-8000-000000000000');
  await expect(page.getByRole('heading', { name: '建立你的個人檔案' })).toBeVisible();
  await page.getByRole('button', { name: '建立並開始' }).click();
  await expect(page.getByRole('heading', { name: '新測試員', level: 2 })).toBeVisible();
});

test('shows "please update app" when stored schemaVersion is higher than supported', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('版本教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('heading', { name: '學生清單' })).toBeVisible();

  // Simulate future app version writing schemaVersion = 99 into kv
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('coachchch');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put({ key: 'schemaVersion', value: 99 });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
      };
    });
  });

  await page.reload();
  await expect(page.getByRole('heading', { name: '請更新 App' })).toBeVisible();
  await expect(page.getByRole('button', { name: '更新並重新載入' })).toBeVisible();
});

test('shows blocked-tabs guard on IndexedDB blocked event and deduplicates Settings source link', async ({
  page,
}) => {
  // Verify Settings page has exactly one Source Code link (card only, no duplicate footer link)
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('設定教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: '原始碼' })).toHaveCount(1);

  // Trigger a genuine blocked IDBOpenDBRequest on next navigation to verify DbGuard blocked UI
  await page.addInitScript(() => {
    const origOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (args[0] === 'coachchch') {
        const fakeReq = new EventTarget() as unknown as IDBOpenDBRequest;
        fakeReq.onblocked = null;
        fakeReq.onsuccess = null;
        fakeReq.onerror = null;
        fakeReq.onupgradeneeded = null;
        setTimeout(() => {
          const ev = new Event('blocked') as IDBVersionChangeEvent;
          if (typeof fakeReq.onblocked === 'function') fakeReq.onblocked(ev);
          fakeReq.dispatchEvent(ev);
        }, 30);
        return fakeReq;
      }
      return origOpen.apply(this, args);
    };
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '請關閉其他 coachchch 分頁' })).toBeVisible();
  await expect(page.getByRole('button', { name: '重新整理' })).toBeVisible();
});

for (const baseRef of UPGRADE_BASE_REFS) {
  test(`upgrade path from ${baseRef} preserves solo and coach data after upgrading to current build`, async ({
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'Multi-version SW upgrade path runs on Chromium',
    );
    test.setTimeout(90_000);

    const oldDist = buildRefDist(baseRef);
    const srv = await startSwitchableServer(oldDist);

    try {
      // --- 1. Solo mode upgrade ---
      const soloCtx = await browser.newContext({ locale: 'zh-TW' });
      await soloCtx.addInitScript(() => {
        Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
        localStorage.setItem('coachchch.iosInstallDismissed', '1');
      });
      const soloOld = await soloCtx.newPage();
      await soloOld.goto(srv.baseUrl);
      await expect(soloOld.getByRole('button', { name: '開始使用' })).toBeVisible();
      const isM13Plus = (await soloOld.getByLabel('怎麼稱呼你').count()) > 0;
      if (isM13Plus) {
        await soloOld.getByLabel('怎麼稱呼你').fill('升級小明');
        await soloOld.getByRole('button', { name: '開始使用' }).click();
        await expect(soloOld.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
        await soloOld.getByRole('button', { name: '自己從空白開始' }).click();
        await soloOld
          .getByRole('dialog')
          .getByRole('button', { name: /從空白開始/ })
          .click();
        await soloOld.getByRole('dialog').getByLabel('課表名稱').fill('升級課表');
        await soloOld.getByRole('dialog').getByRole('button', { name: '建立' }).click();
      } else {
        await soloOld.locator('input[value="solo"]').check();
        await soloOld.getByLabel('你的暱稱').fill('升級小明');
        await soloOld.getByRole('button', { name: '開始使用' }).click();
        await expect(soloOld.getByRole('heading', { name: '升級小明', level: 2 })).toBeVisible();
        await soloOld.getByRole('button', { name: '新增計畫' }).click();
        await soloOld
          .getByRole('dialog')
          .getByRole('button', { name: /從空白開始/ })
          .click();
        await soloOld.getByRole('dialog').getByLabel('計畫名稱').fill('升級課表');
        await soloOld.getByRole('dialog').getByRole('button', { name: '建立' }).click();
      }
      await expect(soloOld.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();
      await soloOld.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await soloOld.reload();
      await expect
        .poll(() => soloOld.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);

      // Deploy current build: old SW downloads new SW into `waiting`, then closing all tabs activates it
      srv.setDir(CURRENT_DIST);
      srv.setSwSuffix('\n/* upgrade-target */');
      await soloOld.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      });
      await expect
        .poll(
          () =>
            soloOld.evaluate(async () => {
              const reg = await navigator.serviceWorker.getRegistration();
              return Boolean(reg?.waiting);
            }),
          { timeout: 15_000 },
        )
        .toBe(true);
      await soloOld.close();
      const soloNew = await soloCtx.newPage();
      await soloNew.goto(srv.baseUrl);
      // After upgrading, solo "/" opens the Today home showing the active program
      await expect(soloNew.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
      await expect(soloNew.getByText(/升級課表/)).toBeVisible();
      await soloNew.getByRole('link', { name: '分析', exact: true }).click();
      await expect(soloNew.getByRole('heading', { name: '每週肌群組數' })).toBeVisible();
      // Verify the new bundle is truly active (Settings source link deduplicated + schemaVersion stamped)
      await soloNew.getByRole('link', { name: '設定', exact: true }).click();
      await expect(soloNew.getByRole('link', { name: '原始碼' })).toHaveCount(1);
      await soloCtx.close();

      // --- 2. Coach mode upgrade ---
      srv.setDir(oldDist);
      srv.setSwSuffix('');
      const coachCtx = await browser.newContext({ locale: 'zh-TW' });
      await coachCtx.addInitScript(() => {
        Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
        localStorage.setItem('coachchch.iosInstallDismissed', '1');
      });
      const coachOld = await coachCtx.newPage();
      await coachOld.goto(srv.baseUrl);
      await expect(coachOld.getByRole('button', { name: '開始使用' })).toBeVisible();
      if (isM13Plus) {
        await coachOld.getByRole('button', { name: /我是教練/ }).click();
        await coachOld.getByLabel(/教練名稱/).fill('升級教練');
      } else {
        await coachOld.getByLabel(/你的名字/).fill('升級教練');
      }
      await coachOld.getByRole('button', { name: '開始使用' }).click();
      await coachOld.getByRole('link', { name: '新增學生' }).click();
      await coachOld.getByLabel('暱稱').fill('升級小芳');
      await coachOld.getByRole('button', { name: '儲存' }).click();
      await expect(coachOld.getByRole('heading', { name: '升級小芳', level: 2 })).toBeVisible();
      await coachOld.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await coachOld.reload();
      await expect
        .poll(() => coachOld.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);

      srv.setDir(CURRENT_DIST);
      srv.setSwSuffix('\n/* upgrade-target */');
      await coachOld.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      });
      await expect
        .poll(
          () =>
            coachOld.evaluate(async () => {
              const reg = await navigator.serviceWorker.getRegistration();
              return Boolean(reg?.waiting);
            }),
          { timeout: 15_000 },
        )
        .toBe(true);
      await coachOld.close();
      const coachNew = await coachCtx.newPage();
      await coachNew.goto(srv.baseUrl);
      await expect(coachNew.getByRole('link', { name: /升級小芳/ })).toBeVisible();
      await coachNew.getByRole('link', { name: /升級小芳/ }).click();
      await expect(coachNew.getByRole('heading', { name: '升級小芳', level: 2 })).toBeVisible();
      await coachCtx.close();
    } finally {
      await srv.close();
    }
  });
}

test('prompt-mode SW shows update banner, never interrupts an active session, and updates on click', async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Service Worker update E2E runs on Chromium');
  test.setTimeout(60_000);

  const srv = await startSwitchableServer(CURRENT_DIST);
  const ctx = await browser.newContext({ locale: 'zh-TW' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });

  try {
    const page = await ctx.newPage();
    await page.goto(srv.baseUrl);
    await page.getByLabel('怎麼稱呼你').fill('更新測試員');
    await page.getByRole('button', { name: '開始使用' }).click();
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    // Start an active free session from Today empty state before triggering a new SW version
    await page.getByRole('button', { name: '自由訓練' }).click();
    await expect(page).toHaveURL(/\/sessions\//);

    // Publish a newer sw.js and trigger update check while inside the workout
    srv.setSwSuffix('\n/* v-next-e2e */');
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });

    // Must NOT force-reload; shows non-intrusive notice without an "Update now" button
    await expect(page.getByText(/請於結束訓練後再更新/)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: '立即更新' })).toHaveCount(0);
    await expect(page).toHaveURL(/\/sessions\//);

    // Leave session and verify "Update now" button appears and reloads to activate new SW
    await page.getByRole('button', { name: '結束訓練' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
    const updateBtn = page.getByRole('button', { name: '立即更新' });
    await expect(updateBtn).toBeVisible();

    await Promise.all([page.waitForNavigation(), updateBtn.click()]);
    await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
    await expect(page.getByRole('button', { name: '立即更新' })).toHaveCount(0);
  } finally {
    await ctx.close();
    await srv.close();
  }
});

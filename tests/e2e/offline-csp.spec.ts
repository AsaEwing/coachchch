// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Offline PWA (including never-visited lazy routes) and strict CSP verification E2E tests (§12).
// Fictional trainees only.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const HEADERS_FILE = readFileSync('public/_headers', 'utf8');
const HEADERS_BY_PATH: Record<string, Record<string, string>> = {};
let currentBucket: Record<string, string> | null = null;
for (const raw of HEADERS_FILE.split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  if (!raw.startsWith(' ') && !raw.startsWith('\t')) {
    currentBucket = HEADERS_BY_PATH[line] ?? {};
    HEADERS_BY_PATH[line] = currentBucket;
    continue;
  }
  const idx = line.indexOf(':');
  if (idx === -1 || !currentBucket) continue;
  currentBucket[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
}
const SECURITY_HEADERS = HEADERS_BY_PATH['/*'] ?? {};
const VERSION_HEADERS = HEADERS_BY_PATH['/version.json'] ?? {};
if (!SECURITY_HEADERS['content-security-policy']) {
  throw new Error('Content-Security-Policy not found in public/_headers');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('works with zero CSP violations under public/_headers policy', async ({ page, context }) => {
  // Verify required release security headers (HSTS without preload, COOP, CORP) and /version.json no-store
  expect(SECURITY_HEADERS['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  expect(SECURITY_HEADERS['strict-transport-security']).not.toContain('preload');
  expect(SECURITY_HEADERS['cross-origin-opener-policy']).toBe('same-origin');
  expect(SECURITY_HEADERS['cross-origin-resource-policy']).toBe('same-origin');
  expect(VERSION_HEADERS['cache-control']).toBe('no-store');

  const cspViolations: string[] = [];
  const consoleErrors: string[] = [];

  await page.addInitScript(() => {
    window.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP_VIOLATION:${e.violatedDirective}:${e.blockedURI}`);
    });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (text.includes('CSP_VIOLATION') || /Content Security Policy/i.test(text)) {
        cspViolations.push(text);
      } else {
        consoleErrors.push(text);
      }
    }
  });

  await context.route('https://**/*', async (route) => {
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<title>external</title>' });
  });

  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        ...SECURITY_HEADERS,
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('安全教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('安全小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '安全小明', level: 2 })).toBeVisible();

  // Visit lazy routes under strict CSP + COOP + CORP
  await page.getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

  // Verify external GitHub link opens safely in a new tab under COOP: same-origin
  const srcLink = page.getByRole('link', { name: '原始碼' });
  await expect(srcLink).toHaveAttribute('target', '_blank');
  await expect(srcLink).toHaveAttribute('rel', /noopener/);
  const popupPromise = page.waitForEvent('popup');
  await srcLink.click();
  const popup = await popupPromise;
  expect(popup.url()).toContain('github.com/AsaEwing/coachchch');
  await popup.close();

  await page.getByRole('link', { name: '瀏覽動作庫與回報動作' }).click();
  await expect(page.getByRole('heading', { name: '動作庫', level: 2 })).toBeVisible();
  await page.getByRole('link', { name: '1RM 計算' }).click();
  await expect(page.getByRole('heading', { name: '1RM 計算器', level: 2 })).toBeVisible();

  expect(cspViolations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('works completely offline including never-visited lazy routes', async ({
  page,
  context,
}, testInfo) => {
  // Service Worker offline interception in headless Playwright is reliable on Chromium.
  test.skip(
    testInfo.project.name !== 'chromium',
    'Service Worker offline cache E2E runs on Chromium',
  );
  test.setTimeout(60_000);

  await page.goto('/');
  // Wait for Workbox SW to install and take control of the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  // Set up a trainee and a program online, deliberately NEVER visiting /settings, /exercises, or /print.
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('離線教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('離線小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '離線小明', level: 2 })).toBeVisible();
  const traineePath = new URL(page.url()).pathname;

  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('離線課表');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();
  const programId = new URL(page.url()).pathname.split('/').pop()!;

  // Go offline!
  await context.setOffline(true);
  await page.goto(traineePath);
  await expect(page.getByRole('heading', { name: '離線小明', level: 2 })).toBeVisible();

  // Log a set offline and view progress offline
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByRole('button', { name: '完成這組' }).first().click();
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('heading', { name: '離線小明', level: 2 })).toBeVisible();

  await page.getByRole('link', { name: '查看進度與統計' }).click();
  await expect(page.getByRole('heading', { name: '進度', level: 2 })).toBeVisible();
  await expect(page.getByText('槓鈴背蹲舉')).toBeVisible();

  // Open NEVER-previously-visited lazy routes while completely offline!
  await page.goto(`${traineePath}/programs/wizard`);
  await expect(page.getByRole('heading', { name: '課表精靈', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: /增肌/ })).toBeVisible();

  await page.getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

  await page.getByRole('link', { name: '瀏覽動作庫與回報動作' }).click();
  await expect(page.getByRole('heading', { name: '動作庫', level: 2 })).toBeVisible();
  await expect(page.getByText('槓鈴背蹲舉')).toBeVisible();

  await page.goto(`/programs/${programId}/print/program`);
  await expect(page.getByRole('button', { name: '列印' })).toBeVisible();

  await context.setOffline(false);
});

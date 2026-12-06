// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for Settings Danger Zone: two-step clear all data, backup download & restore,
// confirmation keyword guard, offline protection, and SW/Cache clearing. Fictional data only.
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

async function seedCoachWithProgram(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('清空測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('虛構清空小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '虛構清空小明', level: 2 })).toBeVisible();

  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('清空前課表');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();
}

test('two-step clear all data downloads backup, wipes IDB/storage/caches, resets to Onboarding, and backup restores data', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  await seedCoachWithProgram(page);

  // Switch theme & palette so we can verify localStorage preferences are reset
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();
  await page.getByLabel('外觀主題').selectOption('light');
  await page.getByRole('button', { name: /朱砂/ }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe('shusha');

  // On Chromium, confirm Service Worker & Cache Storage exist before clearing
  const isChromium = testInfo.project.name === 'chromium';
  if (isChromium) {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const cache = await caches.open('coachchch-e2e-sentinel');
      await cache.put('/sentinel', new Response('ok'));
    });
    const beforeCaches = await page.evaluate(() => caches.keys());
    expect(beforeCaches).toContain('coachchch-e2e-sentinel');
  }

  // Open Danger Zone dialog
  const dangerSection = page.locator('section', { hasText: '危險區域' });
  await dangerSection.getByRole('button', { name: '清除所有資料' }).click();
  const alert = page.getByRole('alertdialog');
  await expect(alert.getByRole('heading', { name: '確定要清除所有資料？' })).toBeVisible();

  // Step 1: confirm button disabled until exact word "清除" is entered
  const step1Btn = alert.getByRole('button', { name: '下載備份並繼續' });
  await expect(step1Btn).toBeDisabled();
  await alert.getByLabel(/請輸入「清除」/).fill('刪除');
  await expect(step1Btn).toBeDisabled();
  await alert.getByLabel(/請輸入「清除」/).fill('清除');
  await expect(step1Btn).toBeEnabled();

  // Click Step 1 -> downloads backup ONLY and switches to Step 2
  const firstDownloadPromise = page.waitForEvent('download');
  await step1Btn.click();
  const firstDownload = await firstDownloadPromise;
  expect(firstDownload.suggestedFilename()).toMatch(
    /^coachchch_清空測試教練_\d{4}-\d{2}-\d{2}\.coachchch$/,
  );
  const backupPath = (await firstDownload.path())!;

  // Step 2: shows saved confirmation + re-download + clear data (data still intact before clicking clear)
  await expect(alert.getByRole('heading', { name: '確認備份已儲存' })).toBeVisible();
  const secondDownloadPromise = page.waitForEvent('download');
  await alert.getByRole('button', { name: '重新下載備份' }).click();
  const secondDownload = await secondDownloadPromise;
  expect(secondDownload.suggestedFilename()).toMatch(/\.coachchch$/);

  // Confirm Step 2 -> wipes all data and hard-reloads to "/" (Onboarding)
  await Promise.all([
    page.waitForNavigation(),
    alert.getByRole('button', { name: '清除資料' }).click(),
  ]);

  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');

  // Palette & theme reset to default celadon; coachchch.* localStorage keys cleared
  const afterState = await page.evaluate(async () => {
    const localKeys = Object.keys(localStorage).filter((k) => k.startsWith('coachchch.'));
    const cacheNames = typeof caches !== 'undefined' ? await caches.keys() : [];
    const counts = await new Promise<{ trainees: number; programs: number }>((resolve) => {
      const open = indexedDB.open('coachchch');
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains('trainees')) {
          db.close();
          resolve({ trainees: 0, programs: 0 });
          return;
        }
        const tx = db.transaction(['trainees', 'programs'], 'readonly');
        const tReq = tx.objectStore('trainees').count();
        const pReq = tx.objectStore('programs').count();
        tx.oncomplete = () => {
          db.close();
          resolve({ trainees: tReq.result, programs: pReq.result });
        };
      };
    });
    return {
      palette: document.documentElement.dataset.palette,
      localKeys,
      cacheNames,
      counts,
    };
  });

  expect(afterState.palette).toBe('celadon');
  expect(afterState.localKeys.filter((k) => k !== 'coachchch.iosInstallDismissed')).toEqual([]);
  expect(afterState.counts).toEqual({ trainees: 0, programs: 0 });
  if (isChromium) {
    expect(afterState.cacheNames).not.toContain('coachchch-e2e-sentinel');
    await expect
      .poll(() =>
        page.evaluate(async () =>
          Boolean((await navigator.serviceWorker.getRegistrations()).length),
        ),
      )
      .toBe(true);
  }

  // Re-enter app and restore the downloaded backup -> trainee & program return intact
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

  await page.getByLabel('匯入專案檔或學生交換檔').setInputFiles(backupPath);
  const importDialog = page.getByRole('dialog');
  const preReplaceBackup = page.waitForEvent('download');
  await importDialog.getByRole('button', { name: '開始匯入' }).click();
  await preReplaceBackup;
  await expect(page.getByText(/取代目前資料/)).toBeVisible();

  await page.getByRole('link', { name: '學生', exact: true }).click();
  await expect(page.getByRole('link', { name: /虛構清空小明/ })).toBeVisible();
  await page.getByRole('link', { name: /虛構清空小明/ }).click();
  await expect(page.getByRole('link', { name: /清空前課表/ })).toBeVisible();
});

test('disables Clear all data button and shows offline hint when offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page.getByRole('heading', { name: '危險區域' })).toBeVisible();

  const clearBtn = page.getByRole('button', { name: '清除所有資料' });
  await expect(clearBtn).toBeEnabled();

  await context.setOffline(true);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    window.dispatchEvent(new Event('offline'));
  });

  await expect(clearBtn).toBeDisabled();
  await expect(
    page.getByText('請連上網路後再清除（清除後需要網路才能重新開啟 App）'),
  ).toBeVisible();

  await context.setOffline(false);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    window.dispatchEvent(new Event('online'));
  });
  await expect(clearBtn).toBeEnabled();
});

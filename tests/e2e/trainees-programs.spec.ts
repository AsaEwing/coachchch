// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional trainees only.
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Force the plain-download path so backups never open a native save dialog.
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

async function startCoach(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
}

async function addTrainee(page: Page, nickname: string) {
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill(nickname);
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: nickname, level: 2 })).toBeVisible();
}

/** Sets stored for the first slot of the first program, read straight from IndexedDB. */
const savedSetCount = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('coachchch');
        open.onsuccess = () => {
          const req = open.result.transaction('programs').objectStore('programs').getAll();
          req.onsuccess = () => {
            const program = req.result[0] as
              { weeks: { days: { slots: { sets: unknown[] }[] }[] }[] } | undefined;
            resolve(program?.weeks[0]?.days[0]?.slots[0]?.sets.length ?? 0);
            open.result.close();
          };
        };
      }),
  );

const noHorizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('coach builds a program and it survives a reload', async ({ page }) => {
  await startCoach(page);
  await addTrainee(page, '測試小明');

  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('四週入門');
  await dialog.getByLabel('週數').fill('4');
  await dialog.getByLabel('每週訓練日數').fill('3');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('tab', { name: '第 4 週' })).toBeVisible();

  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();
  await page.getByLabel('次數').fill('5');
  await page.getByRole('button', { name: '＋ 新增一組（複製上一組）' }).click();
  await expect(page.getByRole('button', { name: '第 2 組個別設定' })).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);

  // Edits are saved asynchronously; wait until IndexedDB has both sets before reloading.
  await expect.poll(() => savedSetCount(page)).toBe(2);
  await page.reload();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();
  await expect(page.getByLabel('次數').first()).toHaveValue('5');
  await expect(page.getByRole('button', { name: '第 2 組個別設定' })).toBeVisible();
});

test('solo mode lands on Today home with personal bottom navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('測試小芳');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: '學生', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '課表', exact: true })).toBeVisible();
});

test('deleting a trainee downloads a backup first', async ({ page }) => {
  await startCoach(page);
  await addTrainee(page, '測試阿華');
  await page.getByRole('button', { name: '刪除學生' }).click();
  await page.getByLabel('輸入學生暱稱以確認').fill('測試阿華');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載備份並刪除' }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^coachchch_測試教練_\d{4}-\d{2}-\d{2}\.coachchch$/,
  );
  await expect(page.getByText('還沒有學生，先新增一位吧。')).toBeVisible();
});

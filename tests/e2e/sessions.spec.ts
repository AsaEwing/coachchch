// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional trainees only.
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

/** Completed sets stored in the first session, read straight from IndexedDB. */
const savedCompleted = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('coachchch');
        open.onsuccess = () => {
          const req = open.result.transaction('sessions').objectStore('sessions').getAll();
          req.onsuccess = () => {
            const s = req.result[0] as
              { entries: { sets: { completed: boolean }[] }[] } | undefined;
            resolve(s?.entries.flatMap((e) => e.sets).filter((x) => x.completed).length ?? 0);
            open.result.close();
          };
        };
      }),
  );

test('logs a session from a program, resumes after reload and advances progress', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();

  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('入門');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('2');
  await dialog.getByRole('button', { name: '建立' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByLabel('次數').fill('5');
  await page.getByRole('button', { name: '＋ 新增一組（複製上一組）' }).click();
  await expect(page.getByRole('button', { name: '第 2 組個別設定' })).toBeVisible();

  await page.goBack();
  await page.getByRole('button', { name: /開始今天的訓練（W1D1）/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  await page.getByRole('button', { name: '完成這組' }).first().click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect.poll(() => savedCompleted(page)).toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.reload();
  await expect(page.getByRole('button', { name: '取消完成' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('timer')).toBeVisible();

  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('button', { name: /開始今天的訓練（W1D2）/ })).toBeVisible();
});

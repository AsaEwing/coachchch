// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional trainees only.
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

/** Free session with one squat set, completed and finished. */
async function logSquat(page: Page, load: string) {
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('課程計畫').selectOption({ label: '自由訓練' });
  await dialog.getByRole('button', { name: '開始訓練' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByLabel('重量（kg）', { exact: true }).fill(load);
  await page.getByLabel('次數', { exact: true }).fill('5');
  await page.getByRole('button', { name: '完成這組' }).click();
  await expect(page.getByRole('button', { name: '取消完成' })).toBeVisible();
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('region', { name: '訓練歷史' })).toBeVisible();
}

test('progress shows the e1RM trend with a PR, and the 1RM calculator works', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();

  await logSquat(page, '100');
  await logSquat(page, '110');
  await expect(page.getByRole('region', { name: '訓練歷史' }).getByRole('link')).toHaveCount(2);

  await page.getByRole('link', { name: '查看進度與統計' }).click();
  await page.getByRole('link', { name: /槓鈴背蹲舉/ }).click();
  await expect(page.locator('canvas')).toBeVisible();
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText('128.3');
  await expect(rows.nth(1)).toContainText('PR');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.getByRole('link', { name: '1RM 計算' }).click();
  await page.getByLabel('重量').fill('100');
  await page.getByLabel('次數').fill('5');
  await expect(page.getByText('116.7 kg').first()).toBeVisible();
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional trainees only.
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

test('auto-progression prefills next equipment weight, supports revert, and respects Settings toggle', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試漸進');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試漸進', level: 2 })).toBeVisible();

  // Create a 1-week, 1-day program with 3 working sets of Barbell Bench Press (8–12 @ 60 kg)
  await page.getByRole('button', { name: '新增課表' }).click();
  const newProg = page.getByRole('dialog');
  await newProg.getByRole('button', { name: /從空白開始/ }).click();
  await newProg.getByLabel('課表名稱').fill('推日漸進');
  await newProg.getByLabel('週數').fill('1');
  await newProg.getByLabel('每週訓練日數').fill('1');
  await newProg.getByRole('button', { name: '建立' }).click();

  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  const picker = page.getByRole('dialog');
  await picker.getByRole('searchbox').fill('槓鈴臥推');
  await picker
    .getByRole('button', { name: /槓鈴臥推/ })
    .first()
    .click();

  await page.getByLabel('重量方式').selectOption('kg');
  await page.getByLabel('次數', { exact: true }).first().fill('8-12');
  await page.getByLabel('重量', { exact: true }).first().fill('60');
  await page.getByRole('button', { name: '＋ 新增一組（複製上一組）' }).click();
  await page.getByRole('button', { name: '＋ 新增一組（複製上一組）' }).click();
  await expect(page.getByRole('button', { name: '第 3 組個別設定' })).toBeVisible();

  // Session #1: complete all 3 sets at 60 kg × 12 (top of 8–12 range)
  await page.goBack();
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await expect(page.getByRole('heading', { name: '槓鈴臥推' })).toBeVisible();
  await expect(page.getByRole('button', { name: /↑/ })).toHaveCount(0);

  const repsInputs1 = page.getByLabel('次數', { exact: true });
  for (let i = 0; i < 3; i++) {
    await repsInputs1.nth(i).fill('12');
  }
  const doneButtons1 = page.getByRole('button', { name: '完成這組' });
  for (let i = 0; i < 3; i++) {
    await doneButtons1.first().click();
  }
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('heading', { name: '測試漸進', level: 2 })).toBeVisible();

  // Session #2: auto-progression prefills 62.5 kg × 8 with ↑ +2.5 kg badge
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await expect(page.getByText(/↑ 表示依上次表現自動帶入的建議/)).toBeVisible();
  const badge = page.getByRole('button', { name: '↑ +2.5 kg' });
  await expect(badge).toBeVisible();

  const weightInputs2 = page.getByLabel('重量（kg）', { exact: true });
  const repsInputs2 = page.getByLabel('次數', { exact: true });
  for (let i = 0; i < 3; i++) {
    await expect(weightInputs2.nth(i)).toHaveValue('62.5');
    await expect(repsInputs2.nth(i)).toHaveValue('8');
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  // Open reason popover and revert to last session's values (60 kg × 12)
  await badge.click();
  await expect(page.getByText(/上次 3 組都做到 12 下（範圍上限）/)).toBeVisible();
  await page.getByRole('button', { name: '改回上次的值' }).click();
  await expect(page.getByRole('button', { name: '已改回上次' })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await expect(weightInputs2.nth(i)).toHaveValue('60');
    await expect(repsInputs2.nth(i)).toHaveValue('12');
  }

  // Skip session #2 and turn OFF auto-progression in Settings
  await page.getByRole('button', { name: '跳過' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '跳過' }).click();
  await expect(page.getByRole('heading', { name: '測試漸進', level: 2 })).toBeVisible();

  await page.getByRole('link', { name: '設定' }).click();
  await expect(page.getByText('規則：雙重漸進')).toBeVisible();
  const toggle = page.getByRole('switch', { name: '自動加重建議' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');

  // Session #3 with toggle OFF: no suggestion badge, uses planned target (60 kg × 8)
  await page.getByRole('link', { name: '學生' }).click();
  await page.getByRole('link', { name: /測試漸進/ }).click();
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await expect(page.getByRole('heading', { name: '槓鈴臥推' })).toBeVisible();
  await expect(page.getByRole('button', { name: /↑/ })).toHaveCount(0);
  await expect(page.getByText(/↑ 表示依上次表現自動帶入的建議/)).toHaveCount(0);
  const weightInputs3 = page.getByLabel('重量（kg）');
  const repsInputs3 = page.getByLabel('次數');
  for (let i = 0; i < 3; i++) {
    await expect(weightInputs3.nth(i)).toHaveValue('60');
    await expect(repsInputs3.nth(i)).toHaveValue('8');
  }
});

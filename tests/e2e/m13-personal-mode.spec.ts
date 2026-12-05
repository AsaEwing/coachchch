// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for M13: single-screen Onboarding, Solo Today home, BottomNav (both modes),
// and Settings mode switching with zero data loss. Fictional data only.
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('Onboarding live language & theme persist across reload and Advanced setup works', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();
  // Solo mode is selected by default with prefilled name "我"
  await expect(page.getByLabel('怎麼稱呼你')).toHaveValue('我');

  // Switch language to English, palette to Shusha, theme to Light — verify live + survives reload
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Before you start' })).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveValue('Me');
  await page.getByRole('button', { name: 'Shusha' }).click();
  await page.getByRole('button', { name: 'Light' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe('shusha');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe('light');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Before you start' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe('shusha');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe('light');

  // Switch back to Traditional Chinese and go through Advanced setup
  await page.getByRole('button', { name: '繁體中文' }).click();
  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();
  await page.getByLabel('怎麼稱呼你').fill('測試小豪');
  await page.getByRole('button', { name: /進階設定/ }).click();
  await expect(page.getByRole('heading', { name: '進階設定' })).toBeVisible();
  await page.getByRole('button', { name: 'lb', exact: true }).click();
  await page.getByLabel(/體重/).fill('165');
  await page.getByRole('button', { name: /用課表精靈產生/ }).click();
  await page.getByRole('button', { name: '完成', exact: true }).click();

  // Lands on Program Wizard for the newly created self trainee
  await expect(page).toHaveURL(/\/programs\/wizard$/);
  await expect(page.getByRole('heading', { name: '課表精靈' })).toBeVisible();
});

test('Solo Today home shows next workout, allows switching day, logs workout, and BottomNav works', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('測試小芸');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();

  // Empty-program guidance is visible
  await expect(page.getByRole('link', { name: /用課表精靈產生/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '自己從空白開始' })).toBeVisible();
  await expect(page.getByRole('button', { name: '自由訓練' })).toBeVisible();

  // BottomNav has 4 solo tabs with "今天" active
  const nav = page.getByRole('navigation', { name: '主要導覽' });
  await expect(nav.getByRole('link', { name: '今天', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(nav.getByRole('link', { name: '課表', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: '分析', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Create a 1-week, 2-day program from Today empty card
  await page.getByRole('button', { name: '自己從空白開始' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('計畫名稱').fill('上下肢二分');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('2');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();

  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  // Return to Today via BottomNav
  await nav.getByRole('link', { name: '今天', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'W1D1' })).toBeVisible();
  await expect(page.getByText('槓鈴背蹲舉')).toBeVisible();

  // Switch day via "換一天" dialog to W1D2, then back to W1D1
  await page.getByRole('button', { name: '換一天' }).click();
  const swap = page.getByRole('dialog');
  await swap.getByRole('button', { name: /W1D2/ }).click();
  await expect(page.getByRole('heading', { name: 'W1D2' })).toBeVisible();
  await page.getByRole('button', { name: '換一天' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /W1D1/ }).click();
  await expect(page.getByRole('heading', { name: 'W1D1' })).toBeVisible();

  // Start workout -> BottomNav hidden during session -> finish -> back to Today with W1D2 next
  await page.getByRole('button', { name: '開始訓練' }).click();
  await expect(page).toHaveURL(/\/sessions\//);
  await expect(page.getByRole('navigation', { name: '主要導覽' })).toHaveCount(0);
  await page.getByLabel('重量（kg）', { exact: true }).first().fill('80');
  await page.getByLabel('次數', { exact: true }).first().fill('5');
  await page.getByRole('button', { name: '完成這組' }).first().click();
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();

  await expect(page.getByRole('heading', { name: '今天', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'W1D2' })).toBeVisible();
  await expect(page.getByText(/總訓練量 400 kg/)).toBeVisible();
  await expect(page.getByRole('link', { name: /W1D1.*400 kg/ })).toBeVisible();

  // Visit Programs & Analysis tabs via BottomNav
  await nav.getByRole('link', { name: '課表', exact: true }).click();
  await expect(page.getByRole('heading', { name: '課表', level: 2 })).toBeVisible();
  await expect(page.getByText('使用中')).toBeVisible();
  await expect(nav.getByRole('link', { name: '課表', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await nav.getByRole('link', { name: '分析', exact: true }).click();
  await expect(page.getByRole('heading', { name: '每週肌群組數' })).toBeVisible();
  await expect(nav.getByRole('link', { name: '分析', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('Coach BottomNav works across all 4 tabs and Settings mode switch preserves all trainees', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  const nav = page.getByRole('navigation', { name: '主要導覽' });
  await expect(nav.getByRole('link', { name: '學生', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Add 2 fictional trainees
  for (const name of ['學員甲', '學員乙']) {
    await nav.getByRole('link', { name: '學生', exact: true }).click();
    await page.getByRole('link', { name: '新增學生' }).click();
    await page.getByLabel('暱稱').fill(name);
    await page.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  }

  // Verify Coach BottomNav tabs
  await nav.getByRole('link', { name: '課表範本', exact: true }).click();
  await expect(page.getByRole('heading', { name: '課表範本' })).toBeVisible();
  await expect(nav.getByRole('link', { name: '課表範本', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await nav.getByRole('link', { name: '1RM 計算', exact: true }).click();
  await expect(page.getByRole('heading', { name: '1RM 計算器' })).toBeVisible();

  await nav.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

  // Switch Coach -> Solo and pick 學員乙 as self
  await page.getByRole('button', { name: '我自己練' }).click();
  const picker = page.getByLabel('作為「自己」的學生');
  await expect(picker).toBeVisible();
  await picker.selectOption({ label: '學員乙' });

  // Verify Solo Programs -> Profile points to 學員乙
  await nav.getByRole('link', { name: '課表', exact: true }).click();
  await page.getByRole('link', { name: '個人資料與匯出' }).click();
  await expect(page.getByRole('heading', { name: '學員乙', level: 2 })).toBeVisible();

  // Switch back to Coach -> both trainees remain intact
  await nav.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '我是教練' }).click();
  await nav.getByRole('link', { name: '學生', exact: true }).click();
  await expect(page.getByRole('link', { name: /學員甲/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /學員乙/ })).toBeVisible();

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

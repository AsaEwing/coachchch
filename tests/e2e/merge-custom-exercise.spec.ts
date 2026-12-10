// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for merging a custom exercise into a built-in library exercise:
// - Custom-only merge entry point, similarity & alias picking, backup download, tombstone removal,
//   and target exercise history continuity.
// - Same-session conflict warning and preserving both entries independently.
// Fictional data only.
import { expect, test, type Page } from '@playwright/test';

async function openExercisesViaNav(page: Page) {
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('link', { name: '瀏覽動作庫與回報動作' }).click();
  await expect(page.getByRole('heading', { name: '動作庫', level: 2 })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('merges a custom exercise into a library exercise, triggers backup download, hides custom exercise, and carries over history', async ({
  page,
}) => {
  // Solo onboarding
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('合併測試者');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Navigate to Exercises library via SPA and create a custom exercise
  await openExercisesViaNav(page);
  await page.getByRole('button', { name: /新增自訂動作/ }).click();
  await page.getByLabel('中文名稱').fill('機械式臥推');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('link', { name: /機械式臥推/ })).toBeVisible();

  // Verify a built-in library exercise does NOT show the merge button
  await page.getByRole('searchbox').fill('坐姿胸推機');
  await page.getByRole('link', { name: /坐姿胸推機/ }).click();
  await expect(page.getByRole('heading', { name: '坐姿胸推機', level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: '合併到動作庫動作…' })).toHaveCount(0);

  // Start a freestyle workout and log a completed set with the custom exercise
  await page.getByRole('link', { name: '今天', exact: true }).click();
  await page.getByRole('button', { name: '自由訓練' }).click();
  await expect(page).toHaveURL(/\/sessions\/.+$/);
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  const picker = page.getByRole('dialog');
  await picker.getByRole('searchbox').fill('機械式臥推');
  await picker.getByRole('button', { name: /機械式臥推.*自訂/ }).click();

  await page.getByLabel('重量（kg）', { exact: true }).first().fill('42.5');
  await page.getByLabel('次數', { exact: true }).first().fill('8');
  await page.getByRole('button', { name: '完成這組' }).first().click();
  await expect(page.getByRole('button', { name: '取消完成' })).toHaveCount(1);

  // Finish session via SPA so IndexedDB writes complete without hard page unload
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Open custom exercise detail page and confirm persisted workout before merging
  await openExercisesViaNav(page);
  await page.getByRole('link', { name: /機械式臥推/ }).click();
  await expect(page.getByText('已用在 1 次訓練、0 份課表')).toBeVisible();
  await expect(page.getByText('42.5 kg × 8')).toBeVisible();
  await page.getByRole('link', { name: '合併到動作庫動作…' }).click();

  // Step 1: Similarity pick suggests 坐姿胸推機 as 最接近
  await expect(page.getByRole('heading', { name: '合併到哪個動作？', level: 2 })).toBeVisible();
  const closestOption = page.getByRole('radio', { name: /坐姿胸推機.*最接近/ });
  await expect(closestOption).toBeVisible();
  await closestOption.click();

  // Step 2: Preview counts and execute merge with automatic backup download
  await expect(page.getByRole('heading', { name: '確認合併', level: 2 })).toBeVisible();
  await expect(page.getByText('1 次')).toBeVisible();
  await expect(page.getByText('重新計算')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載備份並合併' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.coachchch$/);

  // Redirected to target library exercise detail with toast and merged history
  await expect(page).toHaveURL(/\/exercises\/machine_chest_press\?merged=1$/);
  await expect(page.getByText('已合併到「坐姿胸推機」，備份已下載')).toBeVisible();
  await expect(page.getByText('已用在 1 次訓練、0 份課表')).toBeVisible();
  await expect(page.getByText('42.5 kg × 8')).toBeVisible();

  // Custom exercise no longer appears in the exercises list
  await page.getByRole('button', { name: '返回' }).click();
  await expect(page.getByRole('heading', { name: '動作庫', level: 2 })).toBeVisible();
  await page.getByRole('searchbox').fill('機械式臥推');
  // Searching alias still finds 坐姿胸推機, NOT the deleted custom exercise
  await expect(page.getByRole('link', { name: /坐姿胸推機/ })).toBeVisible();
  await expect(page.getByText('自訂', { exact: true })).toHaveCount(0);
});

test('shows conflict warning when a session contains both custom and target exercises and keeps both entries separate', async ({
  page,
}) => {
  // Solo onboarding
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('衝突測試者');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Create a custom exercise and wait for it to appear in the list (persisted in IndexedDB)
  await openExercisesViaNav(page);
  await page.getByRole('button', { name: /新增自訂動作/ }).click();
  await page.getByLabel('中文名稱').fill('自訂胸推');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('link', { name: /自訂胸推/ })).toBeVisible();

  // Start a freestyle session with BOTH the custom exercise and the target library exercise
  await page.getByRole('link', { name: '今天', exact: true }).click();
  await page.getByRole('button', { name: '自由訓練' }).click();
  await expect(page).toHaveURL(/\/sessions\/.+$/);

  // Add custom exercise (60 kg x 8)
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  let picker = page.getByRole('dialog');
  await picker.getByRole('searchbox').fill('自訂胸推');
  await picker.getByRole('button', { name: /自訂胸推.*自訂/ }).click();
  await page.getByLabel('重量（kg）', { exact: true }).first().fill('60');
  await page.getByLabel('次數', { exact: true }).first().fill('8');
  await page.getByRole('button', { name: '完成這組' }).first().click();
  await expect(page.getByRole('button', { name: '取消完成' })).toHaveCount(1);

  // Add target library exercise 坐姿胸推機 (50 kg x 10)
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  picker = page.getByRole('dialog');
  await picker.getByRole('searchbox').fill('坐姿胸推機');
  await picker
    .getByRole('button', { name: /坐姿胸推機/ })
    .first()
    .click();
  await page.getByLabel('重量（kg）', { exact: true }).nth(1).fill('50');
  await page.getByLabel('次數', { exact: true }).nth(1).fill('10');
  await page.getByRole('button', { name: '完成這組' }).first().click();
  await expect(page.getByRole('button', { name: '取消完成' })).toHaveCount(2);

  // Finish session via SPA so all IndexedDB updates flush cleanly
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Merge custom exercise into 坐姿胸推機
  await openExercisesViaNav(page);
  await page.getByRole('link', { name: /自訂胸推/ }).click();
  await expect(page.getByText('已用在 1 次訓練、0 份課表')).toBeVisible();
  await page.getByRole('link', { name: '合併到動作庫動作…' }).click();
  await page.getByLabel('搜尋動作庫（名稱、別名）').fill('坐姿胸推機');
  await page
    .getByRole('radio', { name: /坐姿胸推機/ })
    .first()
    .click();

  // Conflict warning is displayed clearly on preview
  await expect(page.getByText('有 1 次訓練同時做了兩個動作')).toBeVisible();
  await expect(page.getByText(/合併後兩筆都會保留/)).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載備份並合併' }).click();
  await downloadPromise;
  await expect(page).toHaveURL(/\/exercises\/machine_chest_press\?merged=1$/);

  // Open the merged session from the target exercise history and confirm BOTH entries remain separate
  await page.locator('a[href^="/sessions/"]').first().click();
  await expect(page.getByRole('heading', { name: '坐姿胸推機' })).toHaveCount(2);
  await expect(page.locator('input[value="60"]')).toHaveCount(1);
  await expect(page.locator('input[value="50"]')).toHaveCount(1);
});

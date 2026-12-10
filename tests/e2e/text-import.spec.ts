// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for v0.2.0 text import (Hevy & Gymwork): paste, preview/mapping override & skip,
// pre-import backup download, remembered aliases, duplicate warning, and coach mode trainee picker.
// Fictional data only.
import { expect, test } from '@playwright/test';
import { GYMWORK_SAMPLE, HEVY_SAMPLE } from '../../src/domain/text-import/fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('solo mode Hevy text import: override guess, skip new, auto-backup, session view, remembered alias & duplicate warning', async ({
  page,
}) => {
  test.setTimeout(60_000);

  // Solo onboarding
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('匯入小練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // Navigate to Settings -> Data -> 匯入文字紀錄
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('link', { name: '匯入文字紀錄' }).click();
  await expect(page.getByRole('heading', { name: '從其他 App 匯入', level: 2 })).toBeVisible();

  // Screen 1: Paste Hevy share text
  await page.getByLabel('貼上分享文字…').fill(HEVY_SAMPLE);
  await expect(page.getByText('辨識為 Hevy：6 個動作、30 組')).toBeVisible();
  await page.getByRole('button', { name: '解析' }).click();

  // Screen 2: Preview & mapping
  await expect(page.getByRole('heading', { name: '預覽與對應動作', level: 2 })).toBeVisible();
  await expect(page.getByText('第二天 拉-背肩')).toBeVisible();

  // Change the `guess` exercise (等側划船 （訓練機）) to another candidate (坐姿划船機)
  const guessCard = page.locator('article', { hasText: '等側划船 （訓練機）' });
  await expect(guessCard.getByText('請確認')).toBeVisible();
  await guessCard.getByRole('button').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /坐姿划船機/ }).click();
  await expect(guessCard.getByText('已選擇')).toBeVisible();
  await expect(guessCard.getByText('坐姿划船機')).toBeVisible();

  // Change a `new` exercise (單臂飛鳥, 8 sets) to skip
  const newCard = page.locator('article', { hasText: '單臂飛鳥' });
  await expect(newCard.getByText('新動作')).toBeVisible();
  await newCard.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: '略過這個動作，不匯入' }).click();
  await expect(newCard.getByText('略過')).toBeVisible();

  await page.getByRole('button', { name: '下一步' }).click();

  // Screen 3: Confirm (solo auto-selected; 30 - 8 = 22 sets)
  await expect(page.getByText('匯入小練（個人模式自動選定）')).toBeVisible();
  await expect(page.getByText('5 個（略過 1）')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '匯入 22 組' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.coachchch$/);

  // Redirected to /sessions/:id?imported=1
  await expect(page).toHaveURL(/\/sessions\/.+\?imported=1$/);
  await expect(page.getByText('已下載備份並完成匯入！')).toBeVisible();
  await expect(page.getByRole('heading', { name: '第二天 拉-背肩', level: 2 })).toBeVisible();
  await expect(page.getByText('坐姿划船機')).toBeVisible();
  // Verify decimal weight 36.25 kg is preserved verbatim
  await expect(page.locator('input[value="36.25"]').first()).toBeVisible();

  // Re-open text import and paste the exact same Hevy text
  await page.goto('/settings/import-text');
  await page.getByLabel('貼上分享文字…').fill(HEVY_SAMPLE);
  await page.getByRole('button', { name: '解析' }).click();

  // Previously overridden exercise is now remembered automatically
  const rememberedCard = page.locator('article', { hasText: '等側划船 （訓練機）' });
  await expect(rememberedCard.getByText('已記住')).toBeVisible();
  await expect(rememberedCard.getByText('坐姿划船機')).toBeVisible();

  // Confirm screen warns about possible duplicate
  await page.getByRole('button', { name: '下一步' }).click();
  await expect(page.getByText('可能重複')).toBeVisible();
});

test('coach mode requires selecting a trainee before Gymwork import and displays duration without clock time', async ({
  page,
}) => {
  test.setTimeout(60_000);

  // Coach onboarding + create trainee
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('匯入測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('匯入阿明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '匯入阿明', level: 2 })).toBeVisible();

  // Open text import via Settings
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('link', { name: '匯入文字紀錄' }).click();

  await page.getByLabel('貼上分享文字…').fill(GYMWORK_SAMPLE);
  await expect(page.getByText('辨識為 Gymwork：3 個動作、9 組')).toBeVisible();
  await page.getByRole('button', { name: '解析' }).click();

  // Library alias matches Gymwork name automatically (單臂滑輪划船 → 單臂坐姿繩索划船)
  const aliasCard = page.locator('article', { hasText: '單臂滑輪划船' });
  await expect(aliasCard.getByText('已對應')).toBeVisible();
  await expect(aliasCard.getByText('單臂坐姿繩索划船')).toBeVisible();

  // Searching by alias inside the mapping picker finds the exercise
  const secondCard = page.locator('article', { hasText: '高位划船機' });
  await secondCard.getByRole('button').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('搜尋動作庫…').fill('機械式臥推');
  await expect(sheet.getByRole('button', { name: '坐姿胸推機' })).toBeVisible();
  await sheet.getByRole('button', { name: '關閉' }).click();

  await page.getByRole('button', { name: '下一步' }).click();

  // Import button is disabled until a trainee is chosen
  const importBtn = page.getByRole('button', { name: '匯入 9 組' });
  await expect(importBtn).toBeDisabled();

  await page.getByRole('radio', { name: '匯入阿明' }).click();
  await expect(importBtn).toBeEnabled();

  const downloadPromise = page.waitForEvent('download');
  await importBtn.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.coachchch$/);

  await expect(page).toHaveURL(/\/sessions\/.+\?imported=1$/);
  await expect(page.getByText('已下載備份並完成匯入！')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My 拉', level: 2 })).toBeVisible();
  await expect(page.getByText(/1 小時 51 分/)).toBeVisible();
  await expect(page.getByText(/經過/)).toHaveCount(0);
});

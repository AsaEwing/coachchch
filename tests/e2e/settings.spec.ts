// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for settings (language, display unit, theme) and iOS Add to Home Screen guide. Fictional data only.
import { expect, test } from '@playwright/test';

const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

test('opens settings, switches language and display unit, and persists across reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { name: '設定', level: 2 })).toBeVisible();

  // Switch display unit to lb and language to English
  await page.getByLabel('顯示單位').selectOption('lb');
  await page.getByLabel('介面語言').selectOption('en');

  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
  await expect(page.getByLabel('Display unit')).toHaveValue('lb');

  // Switch theme to light and verify no horizontal overflow
  await page.getByLabel('Theme').selectOption('light');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe('light');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
  await expect(page.getByLabel('Display unit')).toHaveValue('lb');
  await expect(page.getByLabel('Language')).toHaveValue('en');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
});

test('shows iOS Add to Home Screen guide once, hides after dismissal, and reopens from settings', async ({
  page,
}) => {
  await page.addInitScript((ua) => {
    Object.defineProperty(navigator, 'userAgent', { get: () => ua });
    Object.defineProperty(navigator, 'standalone', { get: () => false });
  }, IPHONE_SAFARI_UA);

  await page.goto('/');
  const guideHeading = page.getByRole('heading', { name: '加入主畫面' });
  await expect(guideHeading).toBeVisible();

  await page.getByRole('button', { name: '我知道了' }).click();
  await expect(guideHeading).toBeHidden();

  await page.reload();
  await expect(guideHeading).toHaveCount(0);

  // Finish onboarding and re-open the guide from Settings
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '設定' }).click();
  await page.getByRole('button', { name: '查看 iOS 加入主畫面說明' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: '加入主畫面' })).toBeVisible();
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
  });
});

test('program wizard creates a 3-day beginner dumbbell program and opens the editor', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('虛構教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('虛構阿明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '虛構阿明', level: 2 })).toBeVisible();

  // Open New Program chooser -> Use wizard
  await page.getByRole('button', { name: '新增課表' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /用精靈建立/ })
    .click();
  await expect(page.getByRole('heading', { name: '課表精靈', level: 2 })).toBeVisible();

  // Q1: Goal -> Hypertrophy
  await page.getByRole('button', { name: /增肌/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();

  // Q2: Days -> 3 days/week
  await page.getByRole('button', { name: '每週 3 天' }).click();
  await page.getByRole('button', { name: '下一步' }).click();

  // Q3: Experience -> Beginner
  await page.getByRole('button', { name: /新手/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();

  // Q4: Equipment -> Dumbbell only
  await page.getByRole('button', { name: /只有啞鈴/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();

  // Q5: Optional duration -> keep default 60 min (6 exercises/day)
  await expect(page.getByRole('button', { name: /約 60 分鐘/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '下一步' }).click();

  // Split selection: Beginner 3-day lists all 3 splits; only recommended has 推薦 badge
  await expect(page.getByRole('button', { name: /全身 ×3.*推薦/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: /上下＋全身/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /推拉腿（PPL）/ })).toBeVisible();
  await expect(page.getByText('替代選項')).toHaveCount(0);
  await page.getByRole('button', { name: '下一步' }).click();

  // Preview page: disclaimer visible, 3 days with 6 exercises each
  await expect(
    page.getByText('此為一般性建議，請依個人狀況調整；有傷病請先諮詢專業人士。'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: /第 1 天：全身 A/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /第 2 天：全身 B/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /第 3 天：全身 C/ })).toBeVisible();
  await expect(page.getByLabel('週數')).toHaveValue('8');

  // Verify no horizontal overflow at current viewport (including 360px mobile-webkit)
  const fitsWidth = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(fitsWidth).toBe(true);

  // Create program draft -> enters ProgramEditor
  await page.getByRole('button', { name: '建立課表草稿' }).click();
  await expect(page.getByRole('tab', { name: '第 8 週' })).toBeVisible();

  // Confirm 3 training days in week 1
  const dayTabs = page.getByRole('tablist').nth(1).getByRole('tab');
  await expect(dayTabs).toHaveCount(3);

  // Confirm 6 dumbbell exercises on Day 1 (Full Body A), starting with Dumbbell Squat
  await expect(page.getByRole('heading', { name: '啞鈴深蹲', level: 4 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(6);

  // Switch to Day 2 and Day 3 and verify 6 exercises each
  await dayTabs.nth(1).click();
  await expect(page.getByRole('heading', { name: '啞鈴直腿硬舉', level: 4 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(6);

  await dayTabs.nth(2).click();
  await expect(page.getByRole('heading', { name: '啞鈴寬距相撲蹲', level: 4 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(6);
});

test('program wizard recommends 6-day PPL A/B with distinct Day 4 vs Day 1 exercises', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('虛構教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('虛構小華');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '虛構小華', level: 2 })).toBeVisible();

  await page.getByRole('button', { name: '新增課表' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /用精靈建立/ })
    .click();

  await page.getByRole('button', { name: /增肌/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '每週 6 天' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: /中階/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: /完整健身房/ }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();

  // Recommended 6-day split is Push/Pull/Legs A/B with New & Recommended badges
  const abCard = page.getByRole('button', { name: /推／拉／腿 A／B.*新.*推薦/ });
  await expect(abCard).toHaveAttribute('aria-pressed', 'true');
  await abCard.click();
  await expect(page.getByText(/第 4 天 · 推日 B（肩為主）/)).toBeVisible();

  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '建立課表草稿' }).click();
  await expect(page.getByRole('tab', { name: '第 8 週' })).toBeVisible();

  const dayTabs = page.getByRole('tablist').nth(1).getByRole('tab');
  await expect(dayTabs).toHaveCount(6);

  // Day 1 (Push) vs Day 4 (Push B) must have different exercises
  const day1Exercises = await page.getByRole('heading', { level: 4 }).allTextContents();
  expect(day1Exercises.length).toBeGreaterThan(0);

  await dayTabs.nth(3).click();
  await expect(page.getByRole('heading', { name: '槓鈴站姿肩推', level: 4 })).toBeVisible();
  const day4Exercises = await page.getByRole('heading', { level: 4 }).allTextContents();
  expect(day4Exercises).not.toEqual(day1Exercises);
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// E2E tests for v0.2.0 Exercise Mapping Report across all 4 browsers (including mobile-webkit-360):
// imports HEVY_SAMPLE (including a guess changed to skip, a new mapped to builtin, a new kept as custom, and a new skipped),
// verifies all 3 groups, unchecks an item, checks privacy, and intercepts GitHub Issue popup without hitting GitHub.
// Fictional data only.
import { expect, test } from '@playwright/test';
import { HEVY_SAMPLE } from '../../src/domain/text-import/fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

test('Hevy import feeds all 3 report groups (including rejected guess), respects uncheck & privacy, and builds valid GitHub Issue URL', async ({
  context,
  page,
}) => {
  test.setTimeout(60_000);

  // Stub GitHub so clicking the Issue link NEVER performs any real network request
  await context.route('https://github.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body>github stub</body></html>',
    });
  });

  // 1. Solo onboarding with a distinct fictional name so we can assert it never leaks into the report
  await page.goto('/');
  await page.getByLabel('怎麼稱呼你').fill('隱私測試小呆');
  await page.getByRole('button', { name: '開始使用' }).click();
  await expect(page.getByRole('link', { name: '設定', exact: true })).toBeVisible();

  // 2. Import HEVY_SAMPLE via Settings -> 匯入文字紀錄
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('link', { name: '匯入文字紀錄' }).click();
  await page.getByLabel('貼上分享文字…').fill(HEVY_SAMPLE);
  await page.getByRole('button', { name: '解析' }).click();
  await expect(page.getByRole('heading', { name: '預覽與對應動作', level: 2 })).toBeVisible();

  // 2a. Change a `guess` (等側划船 （訓練機）) to skip -> must appear in「比對不到的名稱」
  const guessCard = page.locator('article', { hasText: '等側划船 （訓練機）' });
  await expect(guessCard.getByText('請確認')).toBeVisible();
  await guessCard.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: '略過這個動作，不匯入' }).click();
  await expect(guessCard.getByText('略過')).toBeVisible();

  // 2b. Map one `new` (傳教式彎舉 （訓練機）) to a built-in exercise -> saved into importAliases
  const preacherCard = page.locator('article', { hasText: '傳教式彎舉 （訓練機）' });
  await preacherCard.getByRole('button').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByPlaceholder('搜尋動作庫…').fill('牧師椅');
  await sheet
    .getByRole('button', { name: /槓鈴牧師椅彎舉/ })
    .first()
    .click();
  await expect(preacherCard.getByText('已選擇')).toBeVisible();

  // 2c. Skip one `new` (單臂飛鳥) -> saved into unmatchedImportNames (outcome: skipped)
  const flyCard = page.locator('article', { hasText: '單臂飛鳥' });
  await flyCard.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: '略過這個動作，不匯入' }).click();
  await expect(flyCard.getByText('略過')).toBeVisible();

  // 2d. Keep remaining `new` exercises (e.g. 坐姿斜下拉划船) as custom exercises
  await page.getByRole('button', { name: '下一步' }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /匯入 \d+ 組/ }).click();
  await downloadPromise;
  await expect(page).toHaveURL(/\/sessions\/.+\?imported=1$/);

  // 3. Return from SessionPage (BottomNav is hidden on /sessions/:id) -> Settings -> 回報動作對應
  await page.getByRole('link', { name: /返回/ }).click();
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('link', { name: '回報動作對應' }).click();
  await expect(page.getByRole('heading', { name: '回報動作對應', level: 2 })).toBeVisible();

  // All 3 groups have items
  const aliasesSection = page.getByRole('region', { name: /動作對應（/ });
  const customSection = page.getByRole('region', { name: /自訂動作（/ });
  const unmatchedSection = page.getByRole('region', { name: /比對不到的名稱（/ });

  await expect(aliasesSection).toBeVisible();
  await expect(customSection).toBeVisible();
  await expect(unmatchedSection).toBeVisible();

  // Verify rejected guess (等側划船 （訓練機）) and skipped new (單臂飛鳥) appear in「比對不到的名稱」
  await expect(
    unmatchedSection.getByRole('checkbox', { name: /等側划船 （訓練機）/ }),
  ).toBeVisible();
  await expect(unmatchedSection.getByRole('checkbox', { name: /單臂飛鳥/ })).toBeVisible();
  // Verify newly created custom exercise (坐姿斜下拉划船) appears in BOTH「自訂動作」and「比對不到的名稱」
  await expect(customSection.getByRole('checkbox', { name: /坐姿斜下拉划船/ })).toBeVisible();
  await expect(unmatchedSection.getByRole('checkbox', { name: /坐姿斜下拉划船/ })).toBeVisible();

  // 4. Uncheck 單臂飛鳥 in「比對不到的名稱」
  const flyRow = unmatchedSection.getByRole('checkbox', { name: /單臂飛鳥/ });
  await flyRow.click();
  await expect(flyRow).toHaveAttribute('aria-checked', 'false');

  // 5. Go to Preview step
  await page.getByRole('button', { name: /預覽（\d+ 項）/ }).click();
  await expect(page.getByRole('heading', { name: '預覽與送出', level: 2 })).toBeVisible();

  const previewBody = await page.locator('pre').innerText();
  expect(previewBody).toContain('<!-- coachchch exercise report v1 -->');
  expect(previewBody).toContain('等側划船 （訓練機）');
  expect(previewBody).toContain('坐姿斜下拉划船');
  // Unchecked item MUST NOT appear in preview
  expect(previewBody).not.toContain('單臂飛鳥');
  // Privacy assertions: no trainee name, weights, or custom UUIDs
  expect(previewBody).not.toContain('隱私測試小呆');
  expect(previewBody).not.toContain('36.25');
  expect(previewBody).not.toContain('28.5');
  expect(previewBody).not.toContain('custom:');

  // 6. Intercept GitHub Issue popup and verify title, body, labels without hitting real GitHub
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('link', { name: '在 GitHub 回報 ↗' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  const issueUrl = new URL(popup.url());
  expect(issueUrl.origin + issueUrl.pathname).toBe(
    'https://github.com/AsaEwing/coachchch/issues/new',
  );
  expect(issueUrl.searchParams.get('labels')).toBe('exercise-report');
  expect(issueUrl.searchParams.get('title')).toMatch(
    /^\[動作回報\] \d+ 個對應、\d+ 個自訂動作、\d+ 個未對應$/,
  );
  const urlBody = issueUrl.searchParams.get('body') ?? '';
  expect(urlBody).toContain('<!-- coachchch exercise report v1 -->');
  expect(urlBody).toContain('等側划船 （訓練機）');
  expect(urlBody).not.toContain('單臂飛鳥');
  expect(urlBody).not.toContain('隱私測試小呆');
  await popup.close();
});

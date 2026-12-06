// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// M11 compact UI verification: zero card/viewport overflow at 360px & 390x844,
// 5-set exercise fits completely in one screen, bulk rest & in-session rest override.
// Fictional trainees only.
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

/** Assert every visible input, select, and button stays inside its card and the viewport width. */
async function assertNoControlOverflow(page: Page, contextLabel: string) {
  const issues = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > vw + 1) {
      problems.push(
        `document scrollWidth ${document.documentElement.scrollWidth} > viewport ${vw}`,
      );
    }
    const controls = [...document.querySelectorAll<HTMLElement>('input, select, button')];
    for (const el of controls) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Skip items inside horizontally scrollable tab bars (intentional horizontal scroll).
      if (el.closest('[role="tablist"]')) continue;
      if (rect.right > vw + 1 || rect.left < -1) {
        problems.push(
          `viewport overflow: ${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim()}" left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)} vw=${vw}`,
        );
      }
      const card = el.closest('li.rounded-xl');
      if (card) {
        const cardRect = card.getBoundingClientRect();
        if (rect.right > cardRect.right + 1 || rect.left < cardRect.left - 1) {
          problems.push(
            `card overflow: ${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim()}" right=${rect.right.toFixed(1)} cardRight=${cardRect.right.toFixed(1)}`,
          );
        }
      }
    }
    return problems;
  });
  expect(issues, `Control overflow on ${contextLabel}`).toEqual([]);
}

test('M11 compact UI: 360px/390x844 zero overflow, 5-set fits in viewport, bulk rest & session rest override', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  // Desktop projects test the 390x844 phone target; mobile-webkit-360 stays at 360px!
  if (testInfo.project.name !== 'mobile-webkit-360') {
    await page.setViewportSize({ width: 390, height: 844 });
  }

  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();
  const traineeUrl = new URL(page.url()).pathname;

  // Create a 1-week, 1-day program with a 5-set compound squat + 1-set isolation bicep curl
  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('M11 測試課表');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();

  // Add Barbell Back Squat (compound)
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  // Configure slot defaults: RPE, kg, 5 reps @ 60 kg, then add 4 more sets (total 5 sets)
  await page.getByLabel('強度').first().selectOption('rpe');
  await page.getByLabel('重量方式').first().selectOption('kg');
  await page.getByLabel('次數').first().fill('5');
  await page.getByLabel('重量', { exact: true }).first().fill('60');
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: '＋ 新增一組（複製上一組）' }).first().click();
  }
  await expect(page.getByRole('button', { name: '第 5 組個別設定' })).toBeVisible();

  // Add Dumbbell Bicep Curl (isolation)
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('啞鈴彎舉');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /啞鈴彎舉/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: '啞鈴彎舉' })).toBeVisible();

  // Verify bulk rest ("統一休息"): 120s main + isolation 60s
  await page.getByRole('button', { name: '統一休息' }).click();
  const bulkDialog = page.getByRole('dialog', { name: '統一設定休息時間' });
  await bulkDialog.getByRole('button', { name: '120s' }).click();
  await expect(bulkDialog.getByRole('checkbox', { name: '孤立動作另外用 60 秒' })).toBeChecked();
  await bulkDialog.getByRole('button', { name: '套用到 這一天' }).click();

  await expect(page.getByLabel('休息秒數').nth(0)).toHaveValue('120');
  await expect(page.getByLabel('休息秒數').nth(1)).toHaveValue('60');

  // Verify zero control overflow on ProgramEditor (including expanded set settings & RIR/RPE help)
  await page.getByRole('button', { name: '第 1 組個別設定' }).first().click();
  await expect(page.getByPlaceholder('沿用 120')).toBeVisible();
  await page.getByRole('button', { name: 'RIR / RPE 是什麼？' }).first().click();
  await assertNoControlOverflow(page, `ProgramEditor (${testInfo.project.name})`);

  // Start SessionPage
  await page.goto(traineeUrl);
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  const squatHeading = page.getByRole('heading', { name: '槓鈴背蹲舉' });
  await expect(squatHeading).toBeVisible();

  // Global main nav must be hidden on SessionPage
  await expect(page.getByRole('link', { name: '課表範本' })).toHaveCount(0);

  // Scroll to the 5-set squat card heading -> all 5 ✓ buttons fit inside viewport at 390x844
  await squatHeading.scrollIntoViewIfNeeded();
  const squatCard = page.locator('li.rounded-xl', { has: squatHeading });
  const checkButtons = squatCard.getByRole('button', { name: '完成這組' });
  await expect(checkButtons).toHaveCount(5);

  const viewportFit = await squatCard.evaluate((card) => {
    const vh = window.innerHeight;
    const btns = [
      ...card.querySelectorAll<HTMLButtonElement>('button[data-touch-exception="session-check"]'),
    ];
    const rects = btns.map((b) => {
      const r = b.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    return { vh, count: rects.length, rects };
  });
  expect(viewportFit.count).toBe(5);
  // Check at 390x844 (or mobile-webkit-360 which has 664px height; verify all 5 fit at 844px)
  if (viewportFit.vh >= 800) {
    for (const r of viewportFit.rects) {
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.bottom).toBeLessThanOrEqual(viewportFit.vh);
    }
  }

  // Focus first weight input -> tweak bar appears -> verify zero control overflow on SessionPage
  await squatCard.getByLabel('重量（kg）').first().focus();
  await expect(page.getByRole('button', { name: '增加重量' })).toBeVisible();
  await assertNoControlOverflow(page, `SessionPage (${testInfo.project.name})`);

  // Complete set 1 -> live volume updates to 300 kg & rest bar starts at 2:00
  await checkButtons.first().click();
  await expect(page.getByText(/總訓練量 300 kg/)).toBeVisible();
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();

  // Tap rest bar -> adjust session rest to 90s ("只改這個動作")
  await timer.getByRole('button', { name: /休息中/ }).click();
  const restSheet = page.getByRole('dialog', { name: '調整這次訓練的休息時間' });
  await restSheet.getByRole('button', { name: '90s' }).click();
  await restSheet.getByRole('button', { name: '套用' }).click();
  await expect(timer).toContainText(/1:30|1:29/);
});

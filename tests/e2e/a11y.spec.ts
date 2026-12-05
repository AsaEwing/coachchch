// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Accessibility (axe-core dark & light), keyboard-only flow, and 360px / 44x44 touch target E2E tests (§12).
// Fictional trainees only.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    // Dismiss iOS banner so axe and keyboard flows focus on main screens (iOS guide has its own test).
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
    if (!localStorage.getItem('coachchch.theme')) {
      localStorage.setItem('coachchch.theme', 'dark');
    }
  });
});

async function assertNoSeriousA11yViolations(page: Page, contextLabel: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    severe,
    `Severe a11y violations on ${contextLabel}:\n${severe
      .map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join(' | ')})`)
      .join('\n')}`,
  ).toEqual([]);
}

async function assert360AndTouchTargets(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, `Horizontal overflow at 360px on ${label}`).toBe(false);

  const undersized = await page.evaluate(() => {
    // Approved M11 compact-row touch exceptions (documented in CLAUDE.md & GEMINI.md).
    const exceptionMin: Record<string, [number, number]> = {
      'session-check': [43.5, 39.5],
      'tweak-btn': [49.5, 35.5],
      'program-set-control': [35.5, 39.5],
      'intensity-help': [43.5, 35.5],
    };
    const buttons = [...document.querySelectorAll<HTMLElement>('button, nav a')];
    const bad: string[] = [];
    for (const el of buttons) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const exc = el.dataset.touchException;
      const [minW, minH] = (exc && exceptionMin[exc]) || [43.5, 43.5];
      if (rect.width < minW || rect.height < minH) {
        bad.push(
          `${el.tagName}:${(el.textContent || el.getAttribute('aria-label') || '').trim()} (${rect.width.toFixed(1)}x${rect.height.toFixed(1)}, min ${minW}x${minH})`,
        );
      }
    }
    return bad;
  });
  expect(undersized, `Touch targets below minimum size on ${label}`).toEqual([]);
}

async function seedFullAppData(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();
  const traineeUrl = new URL(page.url()).pathname;

  // Create a 1-week, 1-day program with Barbell Squat
  await page.getByRole('button', { name: '新增課表' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('課表名稱').fill('入門課表');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();
  const programUrl = new URL(page.url()).pathname;

  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  // Start a session and log one completed set so Progress has real data
  await page.goto(traineeUrl);
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).click();
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();
  const sessionUrl = new URL(page.url()).pathname;
  await page.getByRole('button', { name: '完成這組' }).first().click();

  return {
    traineeUrl,
    programUrl,
    wizardUrl: `${traineeUrl}/programs/wizard`,
    sessionUrl,
    analysisUrl: `${traineeUrl}/analysis`,
    progressUrl: `${traineeUrl}/progress`,
  };
}

test('passes axe-core (dark & light) and 360px / 44x44 checks on all core pages', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  // Run the full dark+light axe sweep on Chromium and mobile-webkit-360 (covers WebKit + 360px).
  const isFullAuditProject =
    testInfo.project.name === 'chromium' || testInfo.project.name === 'mobile-webkit-360';
  test.skip(!isFullAuditProject, 'Full 16-page axe matrix runs on chromium and mobile-webkit-360');

  // Check onboarding screen first
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();
  await assertNoSeriousA11yViolations(page, 'onboarding (dark)');
  if (testInfo.project.name === 'mobile-webkit-360') {
    await assert360AndTouchTargets(page, 'onboarding (360px dark)');
  }

  const urls = await seedFullAppData(page);
  const routes: [string, string][] = [
    ['home', '/'],
    ['trainee', urls.traineeUrl],
    ['program', urls.programUrl],
    ['wizard', urls.wizardUrl],
    ['session', urls.sessionUrl],
    ['analysis', urls.analysisUrl],
    ['progress', urls.progressUrl],
    ['settings', '/settings'],
    ['exercises', '/exercises'],
  ];

  // Dark theme audit + 360px/touch-target check
  for (const [name, url] of routes) {
    await page.goto(url);
    await expect(page.locator('main')).toBeVisible();
    await assertNoSeriousA11yViolations(page, `${name} (dark)`);
    if (testInfo.project.name === 'mobile-webkit-360') {
      await assert360AndTouchTargets(page, `${name} (360px dark)`);
    }
  }

  // Switch to light theme and re-run axe across all core pages
  await page.goto('/settings');
  await page.getByLabel('外觀主題').selectOption('light');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe('light');

  for (const [name, url] of routes) {
    await page.goto(url);
    await expect(page.locator('main')).toBeVisible();
    await assertNoSeriousA11yViolations(page, `${name} (light)`);
  }

  // Verify Dialog closes with Escape key
  await page.goto(urls.traineeUrl);
  await page.getByRole('button', { name: '新增課表' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('desktop keyboard-only flow: add a trainee and log one set', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-webkit-360', 'Desktop keyboard test');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '開始之前' })).toBeVisible();

  // Select coach mode via keyboard, type coach name, and submit Onboarding with Enter
  await page.getByRole('button', { name: /我是教練/ }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel(/教練名稱/).focus();
  await page.keyboard.type('鍵盤教練');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '學生清單' })).toBeVisible();

  // Navigate to Add trainee via keyboard focus + Enter
  await page.getByRole('link', { name: '新增學生' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('暱稱')).toBeVisible();
  await page.getByLabel('暱稱').focus();
  await page.keyboard.type('鍵盤小明');
  await page.getByRole('button', { name: '儲存' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '鍵盤小明', level: 2 })).toBeVisible();

  // Start a free session via keyboard
  await page.getByRole('button', { name: /開始今天的訓練/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '開始訓練' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '＋ 加入動作' })).toBeVisible();

  // Add an exercise via keyboard
  await page.getByRole('button', { name: '＋ 加入動作' }).focus();
  await page.keyboard.press('Enter');
  const search = page.getByRole('dialog').getByRole('searchbox');
  await search.focus();
  await page.keyboard.type('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  // Complete the first set via keyboard Space/Enter
  await page.getByRole('button', { name: '完成這組' }).first().focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: '取消完成' }).first()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// M12 E2E: Weekly muscle analysis (360px 3-col, week switch, target persistence),
// 6-palette persistence, and axe-core 0 serious/critical across all 12 theme combinations.
// Fictional trainees only.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PALETTES = ['celadon', 'gunjo', 'rokusho', 'shusha', 'kincha', 'haizakura'] as const;
const PALETTE_LABELS: Record<(typeof PALETTES)[number], string> = {
  celadon: '青瓷',
  gunjo: '群青',
  rokusho: '綠青',
  shusha: '朱砂',
  kincha: '金茶',
  haizakura: '灰櫻',
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    localStorage.setItem('coachchch.iosInstallDismissed', '1');
  });
});

async function seedTraineeWithWorkout(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();
  const traineeUrl = new URL(page.url()).pathname;

  // Log a free session with Bench Press (1 completed working set)
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('課表').selectOption({ label: '自由訓練' });
  await dialog.getByRole('button', { name: '開始訓練' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('臥推');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴臥推/ })
    .first()
    .click();
  await page.getByLabel('重量（kg）', { exact: true }).fill('60');
  await page.getByLabel('次數', { exact: true }).fill('8');
  await page.getByRole('button', { name: '完成這組' }).click();
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();

  return traineeUrl;
}

test('analysis page works at 360px without overflow, switches weeks, and persists targets & theme palette across reload', async ({
  page,
}) => {
  const traineeUrl = await seedTraineeWithWorkout(page);

  // Open Analysis page from TraineePage
  await page.getByRole('link', { name: '每週肌群分析' }).click();
  await expect(page.getByRole('heading', { name: '每週肌群組數' })).toBeVisible();

  // Zero horizontal overflow (even at 360px) and 3-column ring grid
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    cols: getComputedStyle(document.querySelector('.grid.grid-cols-3')!).gridTemplateColumns.split(
      ' ',
    ).length,
  }));
  expect(layout.overflow).toBe(false);
  expect(layout.cols).toBe(3);

  // This week shows Chest 1 / 10 (不足), last week shows 0 / 10 (未練)
  await expect(page.getByRole('button', { name: /1\s*\/ 10 組.*胸.*不足/ })).toBeVisible();
  await page.getByRole('button', { name: '上週' }).click();
  await expect(page.getByRole('button', { name: /0\s*\/ 10 組.*胸.*未練/ })).toBeVisible();
  await page.getByRole('button', { name: '本週' }).click();

  // Tap Chest card -> anatomy dialog with front & back SVGs
  await page.getByRole('button', { name: /1\s*\/ 10 組.*胸.*不足/ }).click();
  const figDialog = page.getByRole('dialog', { name: '胸' });
  await expect(figDialog.getByRole('img', { name: '人體正面肌群位置圖' })).toBeVisible();
  await expect(figDialog.getByRole('img', { name: '人體背面肌群位置圖' })).toBeVisible();
  await figDialog.getByRole('button', { name: '關閉' }).click();

  // Adjust Chest target for this trainee (+2 -> 12) and reload -> persisted
  await page.getByRole('button', { name: '調整目標' }).click();
  const targetDialog = page.getByRole('dialog', { name: '每週目標組數' });
  await targetDialog.getByRole('button', { name: '胸目標加 1 組' }).click();
  await targetDialog.getByRole('button', { name: '胸目標加 1 組' }).click();
  await targetDialog.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('button', { name: /1\s*\/ 12 組.*胸.*不足/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: /1\s*\/ 12 組.*胸.*不足/ })).toBeVisible();

  // Switch theme palette on SettingsPage and verify persistence across reload
  await page.goto('/settings');
  await page.getByRole('button', { name: /朱砂/ }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe('shusha');
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe('shusha');
  await expect(page.getByRole('button', { name: /朱砂/ })).toHaveAttribute('aria-pressed', 'true');

  // Verify navigating back to analysis still works cleanly
  await page.goto(`${traineeUrl}/analysis`);
  await expect(page.getByRole('button', { name: /1\s*\/ 12 組.*胸.*不足/ })).toBeVisible();
});

test('all 12 palette x dark/light theme combinations pass axe-core with 0 serious/critical violations', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  // Run the full 12-combination axe sweep on chromium and mobile-webkit-360
  test.skip(
    testInfo.project.name !== 'chromium' && testInfo.project.name !== 'mobile-webkit-360',
    'Full 12-palette axe matrix runs on chromium and mobile-webkit-360',
  );

  const traineeUrl = await seedTraineeWithWorkout(page);

  for (const mode of ['dark', 'light'] as const) {
    await page.goto('/settings');
    await page.getByLabel('外觀主題').selectOption(mode);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(mode);

    for (const palette of PALETTES) {
      await page.goto('/settings');
      await page.getByRole('button', { name: new RegExp(PALETTE_LABELS[palette]) }).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
        .toBe(palette);

      // Verify html/body background, meta theme-color/color-scheme, and opaque BottomNav track the active theme
      const chrome = await page.evaluate(() => {
        const rootStyle = getComputedStyle(document.documentElement);
        const bodyStyle = getComputedStyle(document.body);
        const nav = document.querySelector('nav[aria-label]');
        const navBg = nav ? getComputedStyle(nav).backgroundColor : '';
        const expectedBgHex = rootStyle.getPropertyValue('--bg').trim();
        const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        const schemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
        return {
          rootBg: rootStyle.backgroundColor,
          bodyBg: bodyStyle.backgroundColor,
          navBg,
          expectedBgHex,
          themeMeta: themeMeta?.content ?? '',
          schemeMeta: schemeMeta?.content ?? '',
          colorScheme: document.documentElement.style.colorScheme,
        };
      });
      expect(chrome.themeMeta.toLowerCase()).toBe(chrome.expectedBgHex.toLowerCase());
      expect(chrome.schemeMeta).toBe(mode);
      expect(chrome.colorScheme).toBe(mode);
      expect(chrome.bodyBg).toBe(chrome.rootBg);
      expect(chrome.navBg).toMatch(/^rgb\(/);

      // Audit both SettingsPage and AnalysisPage under every palette x mode combination
      for (const [label, path] of [
        ['settings', '/settings'],
        ['analysis', `${traineeUrl}/analysis`],
      ] as const) {
        if (new URL(page.url()).pathname !== path) await page.goto(path);
        await expect(page.locator('main')).toBeVisible();
        const results = await new AxeBuilder({ page }).analyze();
        const severe = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(
          severe,
          `Axe severe violations on ${palette}.${mode} (${label}):\n${severe
            .map(
              (v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join(' | ')})`,
            )
            .join('\n')}`,
        ).toEqual([]);
      }
    }
  }
});

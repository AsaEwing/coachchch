// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional trainees only.
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Force the plain-download path so exports never open a native save or share sheet.
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-TW'] });
    // The print dialog would block the test; record the call instead.
    window.print = () => {
      (window as { printed?: number }).printed =
        ((window as { printed?: number }).printed ?? 0) + 1;
    };
  });
});

const bytesOf = async (download: Download) => readFile((await download.path())!);

async function openExportMenu(page: Page) {
  await page.getByRole('button', { name: '匯出 ▾' }).click();
  return page.getByRole('menu');
}

test('exports the log as CSV and AI Markdown, and a program as print page and PNG', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();
  await page.getByRole('link', { name: '新增學生' }).click();
  await page.getByLabel('暱稱').fill('測試小明');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('heading', { name: '測試小明', level: 2 })).toBeVisible();

  // One finished free session with a squat set.
  await page.getByRole('button', { name: /開始今天的訓練/ }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('課程計畫').selectOption({ label: '自由訓練' });
  await dialog.getByRole('button', { name: '開始訓練' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByLabel('重量（kg）', { exact: true }).fill('100');
  await page.getByLabel('次數', { exact: true }).fill('5');
  await page.getByRole('button', { name: '完成這組' }).click();
  await page.getByRole('button', { name: '結束訓練' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '結束訓練' }).click();
  await expect(page.getByRole('region', { name: '訓練歷史' })).toBeVisible();

  let download = page.waitForEvent('download');
  await (await openExportMenu(page)).getByRole('menuitem', { name: '訓練紀錄（CSV）' }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/^coachchch_測試小明_.*\.csv$/);
  const csvText = (await bytesOf(csv)).toString('utf8');
  expect(csvText.charCodeAt(0)).toBe(0xfeff);
  const [header, row] = csvText.slice(1).split('\r\n');
  expect(header).toMatch(/^date,trainee,/);
  expect(row).toContain('bb_back_squat,槓鈴背蹲舉');
  expect(row).toContain(',100,kg,');

  download = page.waitForEvent('download');
  await (await openExportMenu(page)).getByRole('menuitem', { name: /AI 用 Markdown/ }).click();
  const md = await download;
  expect(md.suggestedFilename()).toMatch(/\.ai\.md$/);
  expect((await bytesOf(md)).toString('utf8')).toContain('format: coachchch-ai-export');

  // A program with one exercise, then print and image exports.
  await page.getByRole('button', { name: '新增計畫' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('計畫名稱').fill('入門');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByLabel('次數').fill('5');
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();
  const editorUrl = page.url();

  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '存成圖片（PNG）' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: '匯出' }).click();
  const png = await bytesOf(await download);
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(1080);

  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '列印／存成 PDF' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '匯出' }).click();
  await expect(page.getByRole('heading', { name: 'W1D1' })).toBeVisible();
  await expect(page.getByText('槓鈴背蹲舉')).toBeVisible();
  await expect(page.getByText(/學生：測試小明/)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as { printed?: number }).printed ?? 0))
    .toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.getByRole('link', { name: /返回/ }).click();
  await expect(page).toHaveURL(editorUrl);
});

test('1-day print page exports as a single PDF page even with 20 trainees', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'page.pdf() is Chromium-only');

  await page.goto('/');
  await page.getByRole('button', { name: /我是教練/ }).click();
  await page.getByLabel(/教練名稱/).fill('測試教練');
  await page.getByRole('button', { name: '開始使用' }).click();

  // Create 20 fictional trainees so a hidden sidebar would have exceeded one A4 page.
  for (let i = 1; i <= 20; i++) {
    const name = `測試學員${String(i).padStart(2, '0')}`;
    await page.getByRole('link', { name: '新增學生' }).click();
    await page.getByLabel('暱稱').fill(name);
    await page.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  }

  await page.getByRole('button', { name: '新增計畫' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /從空白開始/ }).click();
  await dialog.getByLabel('計畫名稱').fill('單日課表');
  await dialog.getByLabel('週數').fill('1');
  await dialog.getByLabel('每週訓練日數').fill('1');
  await dialog.getByRole('button', { name: '建立' }).click();
  await page.getByRole('button', { name: '＋ 加入動作' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('背蹲');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /槓鈴背蹲舉/ })
    .click();
  await page.getByLabel('次數').fill('5');
  await expect(page.getByRole('heading', { name: '槓鈴背蹲舉' })).toBeVisible();

  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '列印／存成 PDF' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '匯出' }).click();
  await expect(page.getByRole('heading', { name: 'W1D1' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);

  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? [];
  expect(pages).toHaveLength(1);
});

// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { expect, test } from '@playwright/test';

test('first launch shows onboarding and the source link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /開始之前|Before you start/ })).toBeVisible();
  const link = page.getByRole('link', { name: /原始碼|Source code/ });
  await expect(link).toHaveAttribute('href', 'https://github.com/AsaEwing/coachchch');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
});

test('no horizontal scroll at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});

test('manifest is standalone', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  expect((await res.json()).display).toBe('standalone');
});

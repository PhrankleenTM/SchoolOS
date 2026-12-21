import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Run without entrance animations so axe sees the final colors, not a fading element.
test.use({ reducedMotion: 'reduce' });

test('login page has no detectable accessibility violations', async ({ page }) => {
  await page.goto('/login');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('student portal has no detectable accessibility violations', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('GRE/2026/0001');
  await page.getByLabel('Password', { exact: true }).fill('Student@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible({ timeout: 30_000 });

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

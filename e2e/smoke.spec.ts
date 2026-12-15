import { expect, test } from '@playwright/test';

test('staff can sign in and see the dashboard', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('principal@greenfield.test');
  await page.getByLabel('Password').fill('Staff@123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Students' })).toBeVisible();
});

test('student can sign in and see the portal', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('GRE/2026/0001');
  await page.getByLabel('Password').fill('Student@123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
});

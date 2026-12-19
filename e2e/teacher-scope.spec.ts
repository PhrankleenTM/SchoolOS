import { expect, test } from '@playwright/test';

test('a teacher only sees their classes in the student filter', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('ada@greenfield.test');
  await page.getByLabel('Password').fill('Staff@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto('/admin/students');
  const select = page.getByLabel('Filter by class');
  await expect(select).toBeVisible();
  await expect.poll(() => select.locator('option').allTextContents()).toHaveLength(2);

  const options = await select.locator('option').allTextContents();
  expect(options).not.toContain('All classes');
  expect(options.every((option) => /^JSS1 [AB]$/.test(option))).toBe(true);

  await page.goto('/admin/attendance');
  const attendanceOptions = await page.locator('#att-class').locator('option').allTextContents();
  expect(attendanceOptions).not.toContain('JSS1 B');
});

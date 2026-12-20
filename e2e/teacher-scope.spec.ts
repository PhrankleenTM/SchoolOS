import { expect, test } from '@playwright/test';

test('a teacher only sees their classes in the student filter', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('ada@greenfield.test');
  await page.getByLabel('Password', { exact: true }).fill('Staff@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto('/admin/students');
  const select = page.getByLabel('Filter by class');
  await expect(select).toBeVisible();
  await expect
    .poll(async () => (await select.locator('option').allTextContents()).join('|'))
    .toContain('JSS1 A');

  const options = await select.locator('option').allTextContents();
  expect(options).not.toContain('All classes');
  expect(options).not.toContain('SS3 A');

  await page.goto('/admin/attendance');
  const attendanceOptions = await page.locator('#att-class').locator('option').allTextContents();
  expect(attendanceOptions).not.toContain('JSS1 B');
});

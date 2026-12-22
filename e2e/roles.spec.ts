import { expect, test, type Page } from '@playwright/test';

// Needs the demo role accounts: npm --workspace server run db:seed-roles
async function login(page: Page, identifier: string) {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill('Staff@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin/);
}

test('each role only sees its own workspace', async ({ page }) => {
  await login(page, 'demo.principal@greenfield.test');
  await expect(page.getByRole('button', { name: 'People', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Analytics', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Platform', exact: true })).toHaveCount(0);
  await expect(page.getByText(/Principal overview/)).toBeVisible();

  await login(page, 'grace@greenfield.test');
  await expect(page.getByRole('button', { name: 'Academics', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fees', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Operations', exact: true })).toHaveCount(0);
  await expect(page.getByText(/Your classes and subjects/)).toBeVisible();

  await login(page, 'demo.bursar@greenfield.test');
  await page.getByRole('button', { name: 'Finance', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Fees', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Ledger', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Academics', exact: true })).toHaveCount(0);
  await expect(page.getByText(/Fees and collections/)).toBeVisible();

  await login(page, 'demo.counselor@greenfield.test');
  await expect(page.getByText('Student wellbeing at a glance.')).toBeVisible();
});

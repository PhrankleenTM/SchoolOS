/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 375, height: 667 } });

async function login(page: Page, identifier: string, password: string, landing: RegExp) {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landing);
}

async function expectNoOverflow(page: Page, path: string) {
  await test.step(path, async () => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
      body: document.body.scrollWidth,
    }));
    expect(
      Math.max(widths.scroll, widths.body),
      `${path} overflows the ${widths.client}px viewport`,
    ).toBeLessThanOrEqual(widths.client + 1);
  });
}

test('staff pages do not overflow on mobile', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, 'principal@greenfield.test', 'Staff@123', /\/admin/);

  const routes = [
    '/admin',
    '/admin/analytics',
    '/admin/academics',
    '/admin/admissions',
    '/admin/announcements',
    '/admin/students',
    '/admin/students/slips',
    '/admin/staff',
    '/admin/attendance',
    '/admin/assessments',
    '/admin/results',
    '/admin/fees',
    '/admin/cbt',
    '/admin/assignments',
    '/admin/operations',
    '/admin/communications',
    '/admin/settings',
  ];
  for (const path of routes) {
    await expectNoOverflow(page, path);
  }
});

test('student portal does not overflow on mobile', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, 'GRE/2026/0001', 'Student@123', /\/portal/);

  const routes = [
    '/portal',
    '/portal/attendance',
    '/portal/results',
    '/portal/fees',
    '/portal/assignments',
    '/portal/timetable',
    '/portal/services',
  ];
  for (const path of routes) {
    await expectNoOverflow(page, path);
  }
});

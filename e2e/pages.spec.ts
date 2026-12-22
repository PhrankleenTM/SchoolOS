import { expect, test, type Page } from '@playwright/test';

async function login(
  page: Page,
  identifier: string,
  password: string,
  landing: RegExp,
) {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landing);
}

async function check(page: Page, path: string, heading: RegExp) {
  await test.step(path, async () => {
    try {
      await page.goto(path);
    } catch {
      // The Vite dev server can abort a navigation under parallel load; retry once.
      await page.goto(path);
    }
    const h1 = page.locator('h1').first();
    await expect(h1).toBeVisible();
    await expect(h1).toHaveText(heading);
    await expect(page.getByText('Page not found')).toHaveCount(0);
  });
}

test('every staff page loads', async ({ page }) => {
  await login(page, 'principal@greenfield.test', 'Staff@123', /\/admin/);

  const routes: [string, RegExp][] = [
    ['/admin', /Welcome/],
    ['/admin/analytics', /Analytics/],
    ['/admin/academics', /Academics/],
    ['/admin/admissions', /Admissions/],
    ['/admin/announcements', /Announcements/],
    ['/admin/students', /Students/],
    ['/admin/alumni', /Alumni/],
    ['/admin/students/slips', /Student slips/],
    ['/admin/staff', /Staff/],
    ['/admin/leave', /Staff leave/],
    ['/admin/payroll', /Payroll/],
    ['/admin/appraisals', /Appraisals/],
    ['/admin/attendance', /Attendance/],
    ['/admin/assessments', /Assessments/],
    ['/admin/results', /Results/],
    ['/admin/fees', /Fees/],
    ['/admin/ledger', /Ledger/],
    ['/admin/bank', /Bank reconciliation/],
    ['/admin/cbt', /CBT exams/],
    ['/admin/assignments', /Assignments/],
    ['/admin/operations', /Operations/],
    ['/admin/communications', /Communications/],
    ['/admin/settings', /Settings/],
    ['/admin/consent', /Consent forms/],
    ['/admin/surveys', /Surveys/],
    ['/admin/conferences', /Parent-teacher conferences/],
    ['/admin/audit-log', /Audit log/],
    ['/admin/export', /Export data/],
    ['/account/password', /Change password/],
  ];

  for (const [path, heading] of routes) {
    await check(page, path, heading);
  }
});

test('public application page loads', async ({ page }) => {
  await page.goto('/apply');
  await expect(
    page.getByRole('heading', { level: 1, name: /Apply for admission/ }),
  ).toBeVisible();
  await expect(page.getByLabel('First name', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Class applying for')).toBeVisible();
});

test('every student portal page loads', async ({ page }) => {
  await login(page, 'GRE/2026/0001', 'Student@123', /\/portal/);

  const routes: [string, RegExp][] = [
    ['/portal', /Hello/],
    ['/portal/attendance', /attendance/i],
    ['/portal/results', /results/i],
    ['/portal/fees', /fees/i],
    ['/portal/assignments', /assignments/i],
    ['/portal/timetable', /timetable/i],
    ['/portal/services', /services/i],
    ['/portal/wellbeing', /wellbeing/i],
    ['/portal/consent', /forms/i],
    ['/portal/surveys', /surveys/i],
    ['/portal/conferences', /conferences/i],
    ['/portal/materials', /materials/i],
    ['/portal/discussions', /discussions/i],
    ['/portal/quizzes', /quizzes/i],
  ];

  for (const [path, heading] of routes) {
    await check(page, path, heading);
  }
});

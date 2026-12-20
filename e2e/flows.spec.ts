import { expect, test, type Page } from '@playwright/test';

async function staffLogin(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('principal@greenfield.test');
  await page.getByLabel('Password', { exact: true }).fill('Staff@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible({ timeout: 30_000 });
}

async function openSection(page: Page, group: string, item: string) {
  await page.getByRole('button', { name: group, exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

test('staff can open a student profile and move through its tabs', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'People', 'Students');
  await expect(page.getByRole('heading', { name: 'Students' })).toBeVisible();

  await page.locator('tbody tr').first().getByRole('link').first().click();
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.getByRole('tab', { name: 'Fees' }).click();
  await expect(page.getByRole('heading', { name: 'Invoices' })).toBeVisible();

  await page.getByRole('tab', { name: 'Tests & Exams' }).click();
  await expect(page.getByRole('heading', { name: 'Score sheet' })).toBeVisible();

  await page.getByRole('tab', { name: 'Documents' }).click();
  await expect(page.getByRole('heading', { name: 'Documents' })).toBeVisible();

  await page.getByRole('tab', { name: 'Support' }).click();
  await expect(page.getByRole('heading', { name: 'Support plans' })).toBeVisible();
});

test('staff can preview class promotion', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'Academics', 'Academics');

  await page.getByRole('tab', { name: 'Classes' }).click();
  await page.getByRole('button', { name: 'Subjects' }).first().click();
  await expect(page.getByRole('button', { name: 'Save subjects' })).toBeVisible();

  await page.getByRole('tab', { name: 'Promotion' }).click();

  await expect(page.getByRole('heading', { name: 'End-of-term rollover' })).toBeVisible();
  await expect(page.getByText(/Planned:/)).toBeVisible();
});

test('staff can open the CBT exam builder and the CSV import', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'Academics', 'CBT exams');

  await expect(page.getByRole('heading', { name: 'CBT exams' })).toBeVisible();
  await expect(page.getByText('Import questions (CSV)')).toBeVisible();
  await expect(page.getByText('Or enter questions one at a time')).toBeVisible();
  await expect(page.getByLabel('Assessment component')).toBeVisible();
  await expect(page.getByLabel('Duration hours')).toBeVisible();
  await expect(page.getByLabel('Duration minutes')).toHaveValue('30');
  await expect(page.getByLabel('Exam kind')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download template' })).toBeVisible();
  await expect(page.getByLabel('Question CSV file')).toBeVisible();

  await page.getByRole('button', { name: 'Analytics' }).first().click();
  await expect(page.getByText(/Attempt outcomes|No attempts yet/)).toBeVisible();
});

test('staff can open a staff profile', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'People', 'Staff');
  await page.locator('tbody tr').first().getByRole('link').first().click();

  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Teaching' }).click();
  await expect(
    page.getByRole('heading', { name: 'Class and subject assignments' }),
  ).toBeVisible();
});

test('staff can open the student edit form', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'People', 'Students');
  await page.locator('tbody tr').first().getByRole('link').first().click();

  await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Full name')).toBeVisible();
  await expect(page.getByLabel('Status')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('staff can open admissions', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'People', 'Admissions');
  await expect(page.getByRole('heading', { level: 1, name: 'Admissions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New application' })).toBeVisible();
});

test('staff can open the timetable and assignments', async ({ page }) => {
  await staffLogin(page);
  await openSection(page, 'Academics', 'Academics');
  await page.getByRole('tab', { name: 'Timetable' }).click();
  await expect(page.getByRole('heading', { name: 'Timetable' })).toBeVisible();

  await openSection(page, 'Academics', 'Assignments');
  await expect(page.getByRole('heading', { level: 1, name: 'Assignments' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New assignment' })).toBeVisible();

  await openSection(page, 'School', 'Communications');
  await expect(page.getByRole('heading', { level: 1, name: 'Communications' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Compose' })).toBeVisible();
});

test('staff can open operations', async ({ page }) => {
  await staffLogin(page);
  await page.getByRole('link', { name: 'Operations' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Operations' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Books' })).toBeVisible();

  await page.getByRole('tab', { name: 'Transport' }).click();
  await expect(page.getByRole('heading', { name: 'Routes' })).toBeVisible();

  await page.getByRole('tab', { name: 'Hostel' }).click();
  await expect(page.getByRole('heading', { name: 'Hostels' })).toBeVisible();

  await page.getByRole('tab', { name: 'Inventory' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();
});

test('staff can open analytics', async ({ page }) => {
  await staffLogin(page);
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Enrollment by class' })).toBeVisible();
});

test('student portal shows attendance, results and fees', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Registration number, email or phone').fill('GRE/2026/0001');
  await page.getByLabel('Password', { exact: true }).fill('Student@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();

  await page.goto('/portal/attendance');
  await expect(page.getByRole('heading', { level: 1, name: /attendance/i })).toBeVisible();

  await page.goto('/portal/results');
  await expect(page.getByRole('heading', { level: 1, name: /results/i })).toBeVisible();

  await page.goto('/portal/fees');
  await expect(page.getByRole('heading', { level: 1, name: /fees/i })).toBeVisible();

  await page.goto('/portal/assignments');
  await expect(page.getByRole('heading', { level: 1, name: /assignments/i })).toBeVisible();

  await page.goto('/portal/timetable');
  await expect(page.getByRole('heading', { level: 1, name: /timetable/i })).toBeVisible();
});

import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (error) => console.log('PAGEERROR:', error.message, '\n', error.stack?.split('\n').slice(0, 4).join('\n')));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('CONSOLE ERROR:', message.text());
});

await page.goto('http://localhost:5173/login');
await page.getByLabel('Registration number, email or phone').fill('principal@greenfield.test');
await page.getByLabel('Password', { exact: true }).fill('Staff@123');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL(/\/admin/, { timeout: 40000 });

await page.goto('http://localhost:5173/admin/assignments');
await page.locator('h1').first().waitFor({ timeout: 40000 });
await page.waitForTimeout(1000);

const classSelect = page.getByLabel('Assignment class');
await page.waitForFunction(
  () => {
    const select = document.querySelector('select[aria-label="Assignment class"]');
    return select && select.querySelectorAll('option').length > 1;
  },
  undefined,
  { timeout: 30000 },
);
const options = await classSelect.locator('option').evaluateAll((els) =>
  els.map((el) => ({ value: el.value, text: el.textContent })),
);
console.log('class options:', options);

for (const option of options.filter((row) => row.value)) {
  await classSelect.selectOption(option.value);
  await page.waitForTimeout(1500);
  console.log('after selecting', option.text, '-> h1 count', await page.locator('h1').count(), 'body start:', JSON.stringify((await page.locator('body').innerText()).slice(0, 120)));
}

await browser.close();

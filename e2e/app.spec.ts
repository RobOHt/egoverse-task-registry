// End to end tests against the deployed site (or E2E_BASE_URL). They use the real network:
// the workbench index is fetched from its own URL and the model from Hugging Face.
import { expect, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

test('overview shows the live numbers and the evaluation', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('task labels, far fewer tasks');
  await expect(page.getByText('Age of the workbench semantic index')).toBeVisible();
  await expect(page.getByText('Thirty common tasks, judged independently')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wash dishes' }).first()).toBeVisible();
});

test('search compares the registry with the live workbench search', async ({ page }) => {
  await page.goto('./#/search?q=wash%20the%20dishes');
  await expect(page.getByRole('link', { name: 'Wash dishes' }).first()).toBeVisible();
  // The workbench column runs the workbench's own index and model in the browser.
  await expect(page.getByText('labels returned')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(/^256$/).first()).toBeVisible();
  await expect(page.getByText('Labels of this task it does not return')).toBeVisible();
  await expect(page.locator('tr', { hasText: 'wash dishes' }).filter({ hasText: 'not in the index' }).first()).toBeVisible();
});

test('a task page lists its spellings with contract checks', async ({ page }) => {
  await page.goto('./#/task/0');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wash dishes');
  const row = page.locator('tr').filter({ has: page.locator('.label-text', { hasText: /^Wash_dishes$/ }) });
  await expect(row.getByText('not lowercase')).toBeVisible();
});

test('the ingest mapper explains each decision and exports a CSV', async ({ page }) => {
  await page.goto('./#/ingest');
  await page.getByRole('button', { name: 'Map task names' }).click();
  const row = (name: string) => page.locator('tbody tr', { hasText: name });
  await expect(row('"Washing_the_dishes"')).toContainText('new spelling of a known task');
  await expect(row('"Washing_the_dishes"')).toContainText('same normalized form as "wash_dishes"');
  await expect(row('"unknown"')).toContainText('rejected by the contract');
  await expect(row('"tidy up the desk"')).toContainText('reviewed verb group');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download mapping CSV' }).click();
  expect((await download).suggestedFilename()).toBe('task-name-mapping.csv');
});

test('the October simulation maps labels that arrived after the index', async ({ page }) => {
  await page.goto('./#/ingest');
  await page.getByRole('button', { name: 'Sample: labels that arrived after the October index' }).click();
  await expect(page.getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Map task names' }).click();
  await expect(page.locator('tbody tr', { hasText: '"wash dishes"' })).toContainText('same normalized form as "wash_dishes"');
});

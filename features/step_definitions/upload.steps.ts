import { strict as assert } from 'node:assert';
import { Given, Then, When, type DataTable } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { region, tileValue } from '../support/ui.js';
import { fixturePath, type TestWorld } from '../support/world.js';

Given('I am on the upload page', async function (this: TestWorld) {
  await this.page.goto('/upload');
  await expect(this.page.getByRole('heading', { level: 1, name: 'Upload results' })).toBeVisible();
});

When('I open the upload page', async function (this: TestWorld) {
  await this.page.goto('/upload');
  await expect(this.page.getByRole('heading', { level: 1, name: 'Upload results' })).toBeVisible();
});

When('I select the file {string}', async function (this: TestWorld, file: string) {
  await this.page.getByLabel('JUnit XML files').setInputFiles(fixturePath(file));
});

When('I select the files {string} and {string}', async function (this: TestWorld, a: string, b: string) {
  await this.page.getByLabel('JUnit XML files').setInputFiles([fixturePath(a), fixturePath(b)]);
});

When('I enter the label {string}', async function (this: TestWorld, label: string) {
  await this.page.getByLabel('Label (optional)').fill(label);
});

When('I submit the upload', async function (this: TestWorld) {
  await this.page.getByRole('button', { name: 'Upload', exact: true }).click();
});

Then('I am taken to the run detail page for the new run', async function (this: TestWorld) {
  await expect(this.page).toHaveURL(/\/runs\/[^/?]+$/);
  const id = new URL(this.page.url()).pathname.split('/').pop()!;
  this.newRunId = id;
  assert.ok(await this.env.db.run.findUnique({ where: { id } }), `run ${id} is not stored`);
  await expect(this.page.getByLabel('Run totals', { exact: true })).toBeVisible();
});

Then('I see the run totals:', async function (this: TestWorld, table: DataTable) {
  const expected = table.hashes()[0]!;
  const tiles: Record<string, string> = { total: 'Total', passed: 'Passed', failed: 'Failed', errors: 'Errors', skipped: 'Skipped' };
  for (const [column, value] of Object.entries(expected)) {
    const tile = tiles[column];
    assert.ok(tile, `unknown column "${column}"`);
    await expect(tileValue(this.page, 'Run totals', tile)).toHaveText(value);
  }
});

Then('I see the suites {string}, {string} and {string}', async function (this: TestWorld, a: string, b: string, c: string) {
  const suites = region(this.page, /^Suites/);
  for (const name of [a, b, c]) await expect(suites.getByRole('rowheader', { name, exact: true })).toBeVisible();
  await expect(suites.getByRole('rowheader')).toHaveCount(3);
});

Then('I see a suite named {string}', async function (this: TestWorld, name: string) {
  await expect(region(this.page, /^Suites/).getByRole('rowheader', { name, exact: true })).toBeVisible();
});

Then('the run detail page shows the label {string}', async function (this: TestWorld, label: string) {
  await expect(this.page).toHaveURL(/\/runs\/[^/?]+$/);
  await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(label);
});

Then('I stay on the upload page', async function (this: TestWorld) {
  // The error appearing proves the request finished; only then is the URL meaningful.
  await expect(this.page.getByRole('alert').first()).toBeVisible();
  await expect(this.page).toHaveURL(/\/upload$/);
});

Then('I see the error {string} for the file {string}', async function (this: TestWorld, message: string, file: string) {
  const item = this.page
    .getByRole('list', { name: 'Selected files' })
    .getByRole('listitem')
    .filter({ hasText: file });
  await expect(item.getByRole('alert')).toContainText(`${file} ${message}`);
});

Then('the upload button is disabled', async function (this: TestWorld) {
  await expect(this.page.getByRole('button', { name: 'Upload', exact: true })).toBeDisabled();
});

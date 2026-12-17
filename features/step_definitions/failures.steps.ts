import { strict as assert } from 'node:assert';
import { Then, When, type DataTable } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { readRows, statusLabel, testResults } from '../support/ui.js';
import type { TestWorld } from '../support/world.js';

function failingTests(world: TestWorld) {
  return world.page.getByRole('table', { name: 'Failing tests' });
}

Then('the failures section lists:', async function (this: TestWorld, table: DataTable) {
  const expected = table.hashes();
  const failures = failingTests(this);
  await expect(failures.getByRole('rowheader')).toHaveCount(expected.length);
  // Columns: Status, Test (row header), Suite, Message.
  const rows = (await readRows(failures)).map((cells) => ({ test: cells[1], suite: cells[2], status: cells[0]?.toLowerCase() }));
  assert.deepEqual(rows, expected);
});

Then('the test {string} is marked {string}', async function (this: TestWorld, name: string, status: string) {
  // Columns: Status, Test (row header), Suite, Message.
  await expect
    .poll(async () => (await readRows(failingTests(this))).find((cells) => cells[1] === name)?.[0])
    .toBe(status);
});

When('I open the test explorer for {string}', async function (this: TestWorld, label: string) {
  await this.page.goto(`/runs/${this.runId(label)}/tests`);
  await expect(this.page.getByRole('heading', { level: 1, name: `Tests in ${label}` })).toBeVisible();
  await expect(testResults(this.page).getByRole('rowheader').first()).toBeVisible();
});

When('I expand the test {string}', async function (this: TestWorld, name: string) {
  const button = testResults(this.page).getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
});

Then('I see the failure message {string}', async function (this: TestWorld, message: string) {
  await expect(testResults(this.page).getByText(message, { exact: true }).first()).toBeVisible();
});

Then('I see a stack trace containing {string}', async function (this: TestWorld, text: string) {
  await expect(this.page.getByLabel('Stack trace')).toContainText(text);
});

function statusChip(world: TestWorld, status: string) {
  // A chip's name is its label plus its count, e.g. "Skipped 1".
  return world.page
    .getByRole('group', { name: 'Filter by status' })
    .getByRole('button', { name: new RegExp(`^${statusLabel(status)}\\b`) });
}

When('I filter by status {string}', async function (this: TestWorld, status: string) {
  await statusChip(this, status).click();
  await expect(statusChip(this, status)).toHaveAttribute('aria-pressed', 'true');
});

Then('I see {int} test(s) in the explorer', async function (this: TestWorld, count: number) {
  await expect(testResults(this.page).getByRole('rowheader')).toHaveCount(count);
});

Then('the URL contains {string}', async function (this: TestWorld, text: string) {
  await expect.poll(() => decodeURIComponent(this.page.url())).toContain(text);
});

When('I filter by suite {string}', async function (this: TestWorld, suite: string) {
  await this.page.getByLabel('Suite').selectOption({ label: suite });
  await expect(this.page).toHaveURL(/[?&]suite=/);
});

Then('every test in the explorer belongs to the suite {string}', async function (this: TestWorld, suite: string) {
  // Columns: Status, Test (row header), Suite, Duration, History.
  await expect
    .poll(async () => [...new Set((await readRows(testResults(this.page))).map((cells) => cells[2]))])
    .toEqual([suite]);
});

When('I search for {string}', async function (this: TestWorld, query: string) {
  await this.page.getByLabel('Search tests').fill(query);
  await expect(this.page).toHaveURL(new RegExp(`[?&]q=${encodeURIComponent(query)}`));
});

Then('I see the test {string}', async function (this: TestWorld, name: string) {
  await expect(testResults(this.page).getByRole('rowheader', { name, exact: true })).toBeVisible();
});

When('I reload the page', async function (this: TestWorld) {
  await this.page.reload();
});

Then('the status filter {string} is still selected', async function (this: TestWorld, status: string) {
  await expect(statusChip(this, status)).toHaveAttribute('aria-pressed', 'true');
});

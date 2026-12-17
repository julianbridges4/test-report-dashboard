import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { Then, When, type DataTable } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { escapeRegExp, readRows, rowFor, runHistory, trendTable } from '../support/ui.js';
import { fixtureBytes, type TestWorld } from '../support/world.js';

When('I open the run history page', async function (this: TestWorld) {
  await this.page.goto('/');
  await expect(this.page.getByRole('heading', { level: 1, name: 'Runs' })).toBeVisible();
});

When('I open the run detail page for {string}', async function (this: TestWorld, label: string) {
  await this.page.goto(`/runs/${this.runId(label)}`);
  await expect(this.page.getByRole('heading', { level: 1, name: label })).toBeVisible();
});

Then('I see {int} run(s) in the run history', async function (this: TestWorld, count: number) {
  await expect(runHistory(this.page).getByRole('rowheader')).toHaveCount(count);
});

Then('I see the message {string}', async function (this: TestWorld, message: string) {
  await expect(this.page.getByRole('main').getByText(message).first()).toBeVisible();
});

Then('I see {string}', async function (this: TestWorld, text: string) {
  await expect(this.page.getByRole('main').getByText(text).first()).toBeVisible();
});

Then('I see a link to the upload page', async function (this: TestWorld) {
  // The page header and the empty state both offer one; either will do.
  const link = this.page.getByRole('main').getByRole('link', { name: /upload/i }).first();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/upload');
});

Then('the run history shows, in order:', async function (this: TestWorld, table: DataTable) {
  const expected = table.hashes();
  const history = runHistory(this.page);
  await expect(history.getByRole('rowheader')).toHaveCount(expected.length);
  // Columns: Run, Uploaded, Total, Passed, Failed, Errors, Skipped, Pass rate, Duration.
  const rows = (await readRows(history)).map((cells) => ({
    label: cells[0],
    total: cells[2],
    passed: cells[3],
    failed: cells[4],
    errors: cells[5],
    skipped: cells[6],
  }));
  assert.deepEqual(rows, expected);
});

Then('the run {string} shows a pass rate of {string}', async function (this: TestWorld, label: string, rate: string) {
  // Cells after the row header: Uploaded, Total, Passed, Failed, Errors, Skipped, Pass rate.
  await expect(rowFor(runHistory(this.page), label).getByRole('cell').nth(6)).toHaveText(rate);
});

Then('the trend chart has {int} run(s)', async function (this: TestWorld, count: number) {
  const table = await trendTable(this.page);
  await expect(table.getByRole('rowheader')).toHaveCount(count);
  // The chart itself draws one column per run.
  await expect(this.page.locator('.recharts-bar-rectangles').first()).toBeAttached();
});

Then('the trend chart shows {int} failing test(s) for {string}', async function (this: TestWorld, count: number, label: string) {
  const table = await trendTable(this.page);
  // Cells after the row header: Total, Passed, Failed, Errors, Skipped, Pass rate.
  const cells = rowFor(table, label).getByRole('cell');
  const failed = Number(await cells.nth(2).textContent());
  const errors = Number(await cells.nth(3).textContent());
  assert.equal(failed + errors, count);
});

When('I click the run {string}', async function (this: TestWorld, label: string) {
  await runHistory(this.page).getByRole('link', { name: label, exact: true }).click();
});

Then('I am on the run detail page for {string}', async function (this: TestWorld, label: string) {
  await expect(this.page).toHaveURL(new RegExp(`/runs/${escapeRegExp(this.runId(label))}$`));
  await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(label);
});

When('I go to the next page of runs', async function (this: TestWorld) {
  await this.page.getByRole('button', { name: 'Next' }).click();
  await expect(this.page).toHaveURL(/[?&]page=2\b/);
});

When('I download the raw report {string}', async function (this: TestWorld, filename: string) {
  const [download] = await Promise.all([
    this.page.waitForEvent('download'),
    this.page.getByRole('region', { name: 'Raw reports' }).getByRole('link', { name: filename }).click(),
  ]);
  assert.equal(download.suggestedFilename(), filename);
  this.downloadedFile = await readFile(await download.path());
});

Then('the downloaded file is identical to the fixture {string}', function (this: TestWorld, file: string) {
  assert.ok(this.downloadedFile, 'nothing was downloaded');
  assert.ok(this.downloadedFile.equals(fixtureBytes(file)), 'downloaded bytes differ from the fixture');
});

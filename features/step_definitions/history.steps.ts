import { strict as assert } from 'node:assert';
import { Then, When, type DataTable } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { region, statusLabel, testResults, tileValue } from '../support/ui.js';
import type { TestWorld } from '../support/world.js';

const SUMMARY = 'Test history summary';

function strip(world: TestWorld) {
  return world.page.getByRole('list', { name: /^Status per run/ });
}

async function stripNames(world: TestWorld): Promise<string[]> {
  return strip(world)
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('aria-label') ?? ''));
}

When('I open the history of the test {string}', async function (this: TestWorld, name: string) {
  await testResults(this.page).getByRole('link', { name: `History of ${name}`, exact: true }).click();
});

Then('I am on the test history page for {string}', async function (this: TestWorld, testKey: string) {
  await expect.poll(() => new URL(this.page.url()).pathname).toBe('/tests/history');
  assert.equal(new URL(this.page.url()).searchParams.get('testKey'), testKey);
  const name = testKey.split('::').pop()!;
  await expect(this.page.getByRole('heading', { level: 1 })).toContainText(name);
});

When('I open the test history for {string}', async function (this: TestWorld, testKey: string) {
  await this.page.goto(`/tests/history?testKey=${encodeURIComponent(testKey)}`);
  await expect(this.page.getByLabel(SUMMARY, { exact: true })).toBeVisible();
});

Then('the status strip shows, from oldest to newest:', async function (this: TestWorld, table: DataTable) {
  const expected = table.hashes().map((row) => `${row.run}: ${statusLabel(row.status!)}`);
  await expect.poll(() => stripNames(this)).toEqual(expected);
});

Then('the status strip does not include {string}', async function (this: TestWorld, label: string) {
  await expect(strip(this).getByRole('link').first()).toBeVisible();
  const names = await stripNames(this);
  assert.ok(!names.some((name) => name.startsWith(`${label}:`)), `strip includes ${label}: ${names.join(', ')}`);
});

Then('I see a pass rate of {string}', async function (this: TestWorld, rate: string) {
  await expect(tileValue(this.page, SUMMARY, 'Pass rate')).toHaveText(rate);
});

Then('I see {int} runs seen', async function (this: TestWorld, count: number) {
  await expect(tileValue(this.page, SUMMARY, 'Runs seen')).toHaveText(String(count));
});

Then('the last failure is in {string}', async function (this: TestWorld, label: string) {
  const link = tileValue(this.page, SUMMARY, 'Last failure').getByRole('link');
  await expect(link).toHaveText(label);
  await expect(link).toHaveAttribute('href', `/runs/${this.runId(label)}`);
});

function badge(world: TestWorld, name: string) {
  return world.page.getByRole('heading', { level: 1 }).getByText(name, { exact: false });
}

Then('I see the {string} badge', async function (this: TestWorld, name: string) {
  await expect(badge(this, name)).toBeVisible();
});

Then('I do not see the {string} badge', async function (this: TestWorld, name: string) {
  // The page has loaded (the summary tiles are visible), so absence is meaningful.
  await expect(this.page.getByLabel(SUMMARY, { exact: true })).toBeVisible();
  await expect(badge(this, name)).toHaveCount(0);
});

When('I click the entry for {string}', async function (this: TestWorld, label: string) {
  await region(this.page, /^Results by run/).getByRole('link', { name: label, exact: true }).click();
});

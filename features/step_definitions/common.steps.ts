import { strict as assert } from 'node:assert';
import { Given, Then } from '@cucumber/cucumber';
import { emptyStore } from '../support/hooks.js';
import type { TestWorld } from '../support/world.js';

Given('the results store is empty', async function () {
  await emptyStore();
});

Given('I have uploaded {string}', async function (this: TestWorld, file: string) {
  await this.seedRun(file);
});

Given('I have uploaded {string} with label {string}', async function (this: TestWorld, file: string, label: string) {
  await this.seedRun(file, label);
});

Given('I have uploaded {string} {int} times', async function (this: TestWorld, file: string, times: number) {
  for (let i = 0; i < times; i++) await this.seedRun(file);
});

Then('no run has been stored', async function (this: TestWorld) {
  assert.equal(await this.env.db.run.count(), 0);
});

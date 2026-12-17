import { strict as assert } from 'node:assert';
import { Then, When, type DataTable } from '@cucumber/cucumber';
import type { RunDetail, RunSummary, TestCaseDto } from '@trd/shared';
import { fixtureBytes, getPath, type TestWorld } from '../support/world.js';

When('I POST the file {string} to {string}', async function (this: TestWorld, file: string, path: string) {
  await this.postFiles(path, [file]);
});

When('I POST the file {string} to {string} with label {string}', async function (this: TestWorld, file: string, path: string, label: string) {
  await this.postFiles(path, [file], label);
});

When('I POST the files {string} and {string} to {string}', async function (this: TestWorld, a: string, b: string, path: string) {
  await this.postFiles(path, [a, b]);
});

When('I POST an empty multipart form to {string}', async function (this: TestWorld, path: string) {
  await this.postFiles(path, []);
});

When('I GET {string}', async function (this: TestWorld, path: string) {
  await this.request(path);
});

When('I GET the detail of run {string}', async function (this: TestWorld, label: string) {
  await this.request(`/api/runs/${this.runId(label)}`);
});

When('I GET the tests of run {string} with query {string}', async function (this: TestWorld, label: string, query: string) {
  await this.request(`/api/runs/${this.runId(label)}/tests?${query}`);
});

When('I GET the raw report {string} of run {string}', async function (this: TestWorld, filename: string, label: string) {
  const runId = this.runId(label);
  const detail = (await this.request(`/api/runs/${runId}`)).json as RunDetail;
  const report = detail.reports.find((r) => r.filename === filename);
  assert.ok(report, `run ${label} has no report named ${filename}`);
  await this.request(`/api/runs/${runId}/raw?reportId=${encodeURIComponent(report.id)}`);
});

Then('the response status is {int}', function (this: TestWorld, status: number) {
  assert.equal(this.response?.status, status, `body: ${this.response?.body.toString()}`);
});

Then('the response has a {string} header pointing to the new run', function (this: TestWorld, header: string) {
  const id = (this.body as unknown as RunSummary).id;
  assert.equal(this.response?.headers.get(header), `/api/runs/${id}`);
});

Then('the response JSON contains:', function (this: TestWorld, table: DataTable) {
  for (const { field, value } of table.hashes()) {
    assert.equal(String(getPath(this.body, field!)), value, `field ${field}`);
  }
});

Then('the response JSON field {string} is {float}', function (this: TestWorld, field: string, value: number) {
  assert.equal(getPath(this.body, field), value);
});

Then('the response JSON field {string} is {string}', function (this: TestWorld, field: string, value: string) {
  assert.equal(getPath(this.body, field), value);
});

Then('the response JSON {string} has {int} entry/entries', function (this: TestWorld, field: string, count: number) {
  const value = getPath(this.body, field);
  assert.ok(Array.isArray(value), `${field} is not an array`);
  assert.equal(value.length, count);
});

Then('the response error code is {string}', function (this: TestWorld, code: string) {
  assert.equal(getPath(this.body, 'error.code'), code);
  assert.equal(typeof getPath(this.body, 'error.message'), 'string');
});

Then('the run labels are, in order: {string}, {string}', function (this: TestWorld, a: string, b: string) {
  const items = this.body.items as RunSummary[];
  assert.deepEqual(items.map((run) => run.label), [a, b]);
});

Then('the run has the suites {string} and {string}', function (this: TestWorld, a: string, b: string) {
  const detail = this.body as unknown as RunDetail;
  assert.deepEqual(detail.suites.map((s) => s.name).sort(), [a, b].sort());
});

Then('the run has {int} raw report(s) named {string}', function (this: TestWorld, count: number, filename: string) {
  const detail = this.body as unknown as RunDetail;
  assert.equal(detail.reports.length, count);
  assert.ok(detail.reports.every((r) => r.filename === filename));
});

Then('every returned test has a status of {string} or {string}', function (this: TestWorld, a: string, b: string) {
  const items = this.body.items as TestCaseDto[];
  assert.ok(items.length > 0, 'no tests returned');
  for (const test of items) assert.ok([a, b].includes(test.status), `${test.name} is ${test.status}`);
});

Then('every returned test has a failure message', function (this: TestWorld) {
  const items = this.body.items as TestCaseDto[];
  assert.ok(items.length > 0, 'no tests returned');
  for (const test of items) assert.ok(test.failureMessage, `${test.name} has no failure message`);
});

Then('the response content type is {string}', function (this: TestWorld, type: string) {
  const header = this.response?.headers.get('content-type') ?? '';
  assert.equal(header.split(';')[0]!.trim(), type);
});

Then('the response body is identical to the fixture {string}', function (this: TestWorld, file: string) {
  assert.ok(this.response?.body.equals(fixtureBytes(file)), 'response bytes differ from the fixture');
});

Then('the OpenAPI document describes the paths:', function (this: TestWorld, table: DataTable) {
  const paths = Object.keys((this.body.paths ?? {}) as Record<string, unknown>);
  for (const { path } of table.hashes()) assert.ok(paths.includes(path!), `missing ${path}; has ${paths.join(', ')}`);
});

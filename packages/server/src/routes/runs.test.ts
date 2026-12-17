import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../test/app.js';

const MIXED = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites>
  <testsuite name="CheckoutTests" timestamp="2026-12-01T10:00:00Z" time="1.5">
    <testcase name="adds item" classname="CheckoutTests" time="0.5"/>
    <testcase name="applies discount code" classname="CheckoutTests" time="0.5">
      <failure message="expected total 90 but was 100" type="AssertionError">at CheckoutTests.java:42</failure>
    </testcase>
    <testcase name="charges saved card" classname="CheckoutTests" time="0.5">
      <error message="NullPointerException"/>
    </testcase>
  </testsuite>
  <testsuite name="LoginTests">
    <testcase name="supports SSO" classname="LoginTests"><skipped/></testcase>
  </testsuite>
</testsuites>
`;
const SEARCH = '<testsuite name="SearchTests"><testcase name="finds items" time="0.25"/></testsuite>';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp({ upload: { maxFileBytes: 1024, maxFiles: 3 } });
});
afterEach(() => t.close());

type Part = { name?: string; filename: string; content: string | Uint8Array; type?: string };

/** POSTs a multipart form with the given files (field "files" by default) and text fields. */
function upload(files: Part[], fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const f of files) {
    form.append(f.name ?? 'files', new Blob([f.content], { type: f.type ?? 'application/xml' }), f.filename);
  }
  return t.app.inject({ method: 'POST', url: '/api/runs', payload: form });
}

const storedRuns = () => t.db.run.count();

describe('POST /api/runs', () => {
  describe('accepted uploads', () => {
    it('stores one file as a run and returns its summary', async () => {
      const res = await upload([{ filename: 'mixed.xml', content: MIXED }], { label: 'ci-123' });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body).toMatchObject({
        label: 'ci-123',
        tests: 4,
        passed: 1,
        failed: 1,
        errors: 1,
        skipped: 1,
        durationMs: 1500,
        sourceTimestamp: '2026-12-01T10:00:00.000Z',
        passRate: 1 / 3,
        reportCount: 1,
      });
      expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
      expect(res.headers.location).toBe(`/api/runs/${body.id}`);
    });

    it('stores suites, test cases and failure details', async () => {
      const res = await upload([{ filename: 'mixed.xml', content: MIXED }]);
      const runId = res.json().id;

      const suites = await t.db.suite.findMany({ where: { runId }, orderBy: { name: 'asc' } });
      expect(suites.map((s) => [s.name, s.tests])).toEqual([
        ['CheckoutTests', 3],
        ['LoginTests', 1],
      ]);
      const failed = await t.db.testCase.findFirstOrThrow({ where: { runId, status: 'failed' } });
      expect(failed).toMatchObject({
        testKey: 'CheckoutTests::applies discount code',
        failureMessage: 'expected total 90 but was 100',
        failureType: 'AssertionError',
        failureDetails: 'at CheckoutTests.java:42',
        durationMs: 500,
      });
      expect(await t.db.testCase.count({ where: { runId } })).toBe(4);
    });

    it('keeps the uploaded file byte-for-byte', async () => {
      const bytes = new TextEncoder().encode(`\uFEFF${MIXED}`);
      const res = await upload([{ filename: 'with-bom.xml', content: bytes, type: 'text/xml' }]);

      const report = await t.db.rawReport.findFirstOrThrow({ where: { runId: res.json().id } });
      expect(Buffer.from(report.xml, 'utf8').equals(Buffer.from(bytes))).toBe(true);
      expect(report).toMatchObject({ filename: 'with-bom.xml', contentType: 'text/xml', sizeBytes: bytes.length });
      expect(report.sha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it('combines several files into one run', async () => {
      const res = await upload([
        { filename: 'mixed.xml', content: MIXED },
        { filename: 'search.xml', content: SEARCH },
      ]);

      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ tests: 5, passed: 2, reportCount: 2, durationMs: 1750 });
      expect(await storedRuns()).toBe(1);
      expect(await t.db.rawReport.count()).toBe(2);
    });

    it('stores no label when none or a blank one is given', async () => {
      expect((await upload([{ filename: 'a.xml', content: SEARCH }])).json().label).toBeNull();
      expect((await upload([{ filename: 'a.xml', content: SEARCH }], { label: '  ' })).json().label).toBeNull();
    });

    it('keeps every upload, including identical re-uploads', async () => {
      const first = await upload([{ filename: 'mixed.xml', content: MIXED }]);
      const second = await upload([{ filename: 'mixed.xml', content: MIXED }]);

      expect(first.json().id).not.toBe(second.json().id);
      expect(await storedRuns()).toBe(2);
      const hashes = await t.db.rawReport.findMany({ select: { sha256: true } });
      expect(new Set(hashes.map((h) => h.sha256)).size).toBe(1);
    });

    it('strips directories from client file names', async () => {
      const res = await upload([{ filename: 'C:\\ci\\out\\search.xml', content: SEARCH }]);
      const report = await t.db.rawReport.findFirstOrThrow({ where: { runId: res.json().id } });
      expect(report.filename).toBe('search.xml');
    });
  });

  describe('rejected uploads store nothing', () => {
    it.each([
      ['malformed XML', 'broken.xml', '<testsuite name="x">', 400, 'MALFORMED_XML', 'broken.xml is not well-formed XML'],
      ['plain text', 'notes.txt', 'just some text', 400, 'MALFORMED_XML', 'notes.txt is not well-formed XML'],
      ['an empty file', 'empty.xml', '', 400, 'MALFORMED_XML', 'empty.xml is not well-formed XML'],
      ['non-JUnit XML', 'pom.xml', '<project/>', 422, 'NOT_JUNIT', 'pom.xml is not a JUnit report'],
    ])('rejects %s', async (_label, filename, content, status, code, message) => {
      const res = await upload([{ filename, content }]);

      expect(res.statusCode).toBe(status);
      expect(res.json().error.code).toBe(code);
      expect(res.json().error.message).toContain(message);
      expect(await storedRuns()).toBe(0);
    });

    it('rejects the whole upload when one of several files is invalid', async () => {
      const res = await upload([
        { filename: 'mixed.xml', content: MIXED },
        { filename: 'broken.xml', content: '<testsuites>' },
      ]);

      expect(res.statusCode).toBe(400);
      expect(res.json().error.message).toMatch(/^broken\.xml /);
      expect(await storedRuns()).toBe(0);
      expect(await t.db.rawReport.count()).toBe(0);
    });

    it('rejects a request with no files', async () => {
      const res = await upload([], { label: 'nothing here' });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('NO_FILES');
    });

    it('rejects a file over the size limit and names it', async () => {
      const big = `<testsuite name="Big">${'<testcase name="t"/>'.repeat(100)}</testsuite>`;
      expect(big.length).toBeGreaterThan(1024);

      const res = await upload([{ filename: 'big.xml', content: big }]);

      expect(res.statusCode).toBe(413);
      expect(res.json().error).toEqual({
        code: 'FILE_TOO_LARGE',
        message: 'big.xml is larger than the 1024 bytes limit',
      });
      expect(await storedRuns()).toBe(0);
    });

    it('rejects more files than allowed', async () => {
      const files = Array.from({ length: 4 }, (_, i) => ({ filename: `r${i}.xml`, content: SEARCH }));
      const res = await upload(files);

      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('TOO_MANY_FILES');
      expect(await storedRuns()).toBe(0);
    });

    it('rejects a label over 200 characters', async () => {
      const res = await upload([{ filename: 'a.xml', content: SEARCH }], { label: 'x'.repeat(201) });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
      expect(await storedRuns()).toBe(0);
    });

    it('rejects files sent in a field other than "files"', async () => {
      const res = await upload([{ name: 'report', filename: 'a.xml', content: SEARCH }]);
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(res.json().error.message).toContain('"report"');
    });

    it.each([
      ['application/json', JSON.stringify({ files: [] })],
      ['application/xml', SEARCH],
    ])('rejects a %s body with 415', async (contentType, payload) => {
      const res = await t.app.inject({
        method: 'POST',
        url: '/api/runs',
        headers: { 'content-type': contentType },
        payload,
      });
      expect(res.statusCode).toBe(415);
      expect(res.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });
  });
});

describe('upload limits', () => {
  it('default to 10 MB per file and 20 files', async () => {
    const { DEFAULT_MAX_FILE_BYTES, DEFAULT_MAX_FILES } = await import('../app.js');
    expect(DEFAULT_MAX_FILE_BYTES).toBe(10 * 1024 * 1024);
    expect(DEFAULT_MAX_FILES).toBe(20);
  });
});

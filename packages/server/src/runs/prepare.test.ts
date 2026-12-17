import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AppError } from '../errors.js';
import { MAX_LABEL_LENGTH, normalizeLabel, prepareRun, safeFilename, type UploadedFile } from './prepare.js';

function file(filename: string, xml: string | Buffer): UploadedFile {
  return { filename, contentType: 'application/xml', bytes: Buffer.isBuffer(xml) ? xml : Buffer.from(xml, 'utf8') };
}

function thrown(fn: () => unknown): AppError {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected an AppError');
}

const A = `<testsuite name="A" timestamp="2026-12-01T10:00:00Z">
  <testcase name="a1" time="1"/><testcase name="a2" time="1"><failure/></testcase>
</testsuite>`;
const B = `<testsuite name="B" timestamp="2026-12-01T09:00:00Z">
  <testcase name="b1" time="0.5"><skipped/></testcase><testcase name="b2"><error/></testcase>
</testsuite>`;

describe('prepareRun', () => {
  it('combines the totals, durations and timestamps of all files', () => {
    const run = prepareRun([file('a.xml', A), file('b.xml', B)], 'nightly');
    expect(run).toMatchObject({
      label: 'nightly',
      tests: 4,
      passed: 1,
      failed: 1,
      errors: 1,
      skipped: 1,
      durationMs: 2500,
    });
    expect(run.sourceTimestamp?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(run.reports.map((r) => r.filename)).toEqual(['a.xml', 'b.xml']);
  });

  it('keeps each file as an exact copy with size and sha256', () => {
    const bytes = Buffer.from(`\uFEFF${A}`, 'utf8');
    const [report] = prepareRun([file('a.xml', bytes)], null).reports;
    expect(Buffer.from(report!.xml, 'utf8').equals(bytes)).toBe(true);
    expect(report!.sizeBytes).toBe(bytes.length);
    expect(report!.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
  });

  it('defaults a missing content type to application/octet-stream', () => {
    const [report] = prepareRun([{ filename: 'a.xml', contentType: '', bytes: Buffer.from(A) }], null).reports;
    expect(report!.contentType).toBe('application/octet-stream');
  });

  it('rejects an empty upload with NO_FILES', () => {
    expect(thrown(() => prepareRun([], null))).toMatchObject({ statusCode: 400, code: 'NO_FILES' });
  });

  it('rejects malformed XML with 400 and names the file', () => {
    const err = thrown(() => prepareRun([file('a.xml', A), file('broken.xml', '<testsuite>')], null));
    expect(err).toMatchObject({ statusCode: 400, code: 'MALFORMED_XML' });
    expect(err.message).toMatch(/^broken\.xml is not well-formed XML: /);
  });

  it('rejects non-JUnit XML with 422 and names the file', () => {
    const err = thrown(() => prepareRun([file('pom.xml', '<project/>')], null));
    expect(err).toMatchObject({ statusCode: 422, code: 'NOT_JUNIT' });
    expect(err.message).toMatch(/^pom\.xml is not a JUnit report: /);
  });

  it('rejects bytes that are not valid UTF-8 as MALFORMED_XML', () => {
    const latin1 = Buffer.from('<testsuite name="caf\xe9"/>', 'latin1');
    const err = thrown(() => prepareRun([file('latin1.xml', latin1)], null));
    expect(err).toMatchObject({ statusCode: 400, code: 'MALFORMED_XML' });
    expect(err.message).toBe('latin1.xml is not well-formed XML: it is not valid UTF-8');
  });
});

describe('normalizeLabel', () => {
  it('trims labels and treats blank as no label', () => {
    expect(normalizeLabel('  build 42 ')).toBe('build 42');
    expect(normalizeLabel('   ')).toBeNull();
    expect(normalizeLabel(null)).toBeNull();
  });

  it(`accepts ${MAX_LABEL_LENGTH} characters and rejects more`, () => {
    expect(normalizeLabel('x'.repeat(MAX_LABEL_LENGTH))).toHaveLength(MAX_LABEL_LENGTH);
    expect(thrown(() => normalizeLabel('x'.repeat(MAX_LABEL_LENGTH + 1)))).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});

describe('safeFilename', () => {
  it.each([
    ['results.xml', 'results.xml'],
    ['C:\\builds\\results.xml', 'results.xml'],
    ['../../etc/results.xml', 'results.xml'],
    ['  ', '(unnamed file)'],
    ['dir/', '(unnamed file)'],
  ])('turns %j into %j', (input, expected) => {
    expect(safeFilename(input)).toBe(expected);
  });
});

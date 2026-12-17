import type { Page, RunDetail, RunSummary, TestCaseDto, TestHistory } from '@trd/shared';

export function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'run-1',
    createdAt: '2026-12-02T10:00:00.000Z',
    label: 'build 2',
    sourceTimestamp: null,
    tests: 10,
    passed: 6,
    failed: 2,
    errors: 1,
    skipped: 1,
    durationMs: 1500,
    passRate: 6 / 9,
    reportCount: 1,
    ...overrides,
  };
}

export function runDetail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    ...run(),
    suites: [
      { id: 'suite-checkout', name: 'CheckoutTests', timestamp: null, hostname: null, tests: 6, passed: 3, failed: 1, errors: 1, skipped: 1, durationMs: 1000 },
      { id: 'suite-login', name: 'LoginTests', timestamp: null, hostname: null, tests: 4, passed: 3, failed: 1, errors: 0, skipped: 0, durationMs: 500 },
    ],
    reports: [{ id: 'report-1', filename: 'mixed_results.xml', sizeBytes: 2048, sha256: 'a'.repeat(64), duplicateOf: null }],
    ...overrides,
  };
}

export function testCase(overrides: Partial<TestCaseDto> = {}): TestCaseDto {
  const name = overrides.name ?? 'applies discount code';
  const classname = overrides.classname ?? 'CheckoutTests';
  return {
    id: `tc-${name}`,
    suiteId: 'suite-checkout',
    suiteName: 'CheckoutTests',
    name,
    classname,
    testKey: `${classname}::${name}`,
    status: 'failed',
    durationMs: 120,
    failureMessage: 'expected total 90 but was 100',
    failureType: 'AssertionError',
    failureDetails: 'AssertionError: expected total 90 but was 100\n    at CheckoutTests.java:42',
    ...overrides,
  };
}

export function page<T>(items: T[], overrides: Partial<Page<T>> = {}): Page<T> {
  return { items, total: items.length, limit: 20, offset: 0, ...overrides };
}

export function history(overrides: Partial<TestHistory> = {}): TestHistory {
  const entry = (n: number, status: 'passed' | 'failed') => ({
    runId: `run-${n}`,
    runCreatedAt: `2026-12-0${n}T00:00:00.000Z`,
    runLabel: `run ${n}`,
    testCaseId: `tc-${n}`,
    status,
    durationMs: n * 100,
    failureMessage: status === 'failed' ? 'session still valid' : null,
  });
  return {
    testKey: 'LoginTests::rejects expired session',
    name: 'rejects expired session',
    classname: 'LoginTests',
    entries: [entry(4, 'failed'), entry(3, 'passed'), entry(2, 'failed'), entry(1, 'passed')],
    stats: { runsSeen: 4, passRate: 0.5, lastFailure: { runId: 'run-4', at: '2026-12-04T00:00:00.000Z' }, flaky: true },
    ...overrides,
  };
}

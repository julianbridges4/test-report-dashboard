// Types and helpers shared by @trd/server and @trd/web.
// See docs/ai/spec.md for the full API contract.

export const TEST_STATUSES = ['passed', 'failed', 'error', 'skipped'] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

/** Test counts by status. `tests` is the sum of the other four. */
export type Totals = {
  tests: number;
  passed: number;
  failed: number;
  errors: number;
  skipped: number;
};

/** Identity of a test across runs: `${classname}::${name}`. */
export function testKey(classname: string, name: string): string {
  return `${classname}::${name}`;
}

/** A stored run as returned by POST /api/runs and GET /api/runs. */
export type RunSummary = Totals & {
  id: string;
  /** Upload time, ISO-8601 UTC. */
  createdAt: string;
  label: string | null;
  /** Earliest suite timestamp in the uploaded XML, ISO-8601 UTC. */
  sourceTimestamp: string | null;
  durationMs: number;
  /** passed / (tests - skipped), from 0 to 1; 1 when nothing ran. */
  passRate: number;
  reportCount: number;
};

/** A page of results with paging metadata. */
export type Page<T> = { items: T[]; total: number; limit: number; offset: number };

export type SuiteSummary = Totals & {
  id: string;
  name: string;
  timestamp: string | null;
  hostname: string | null;
  durationMs: number;
};

/** Metadata of one uploaded file; GET /api/runs/:runId/raw?reportId= returns its XML. */
export type RawReportMeta = { id: string; filename: string; sizeBytes: number; sha256: string };

/** The earliest earlier run that holds a file with the same bytes (same sha256). */
export type DuplicateOf = { runId: string; runLabel: string | null; runCreatedAt: string; filename: string };

/** A raw report as listed in a run's detail, flagged when an earlier run already has it. */
export type RunReport = RawReportMeta & { duplicateOf: DuplicateOf | null };

/** GET /api/runs/:runId */
export type RunDetail = RunSummary & { suites: SuiteSummary[]; reports: RunReport[] };

/** One test case in a run (GET /api/runs/:runId/tests). */
export type TestCaseDto = {
  id: string;
  suiteId: string;
  suiteName: string;
  name: string;
  classname: string;
  testKey: string;
  status: TestStatus;
  durationMs: number;
  failureMessage: string | null;
  failureType: string | null;
  failureDetails: string | null;
};

export type TestHistoryEntry = {
  runId: string;
  runCreatedAt: string;
  runLabel: string | null;
  testCaseId: string;
  status: TestStatus;
  durationMs: number;
  failureMessage: string | null;
};

/** GET /api/tests/history?testKey= */
export type TestHistory = {
  testKey: string;
  name: string;
  classname: string;
  /** Newest first. */
  entries: TestHistoryEntry[];
  stats: {
    /** Number of runs that contain this test. */
    runsSeen: number;
    /** passed / (entries - skipped) over all entries; null when the test never ran. */
    passRate: number | null;
    /** Most recent failed or error entry. */
    lastFailure: { runId: string; at: string } | null;
    /** Status flipped between passing and failing at least twice in the last 10 entries. */
    flaky: boolean;
  };
};

/** Error body returned by every API endpoint. */
export type ApiError = { error: { code: string; message: string } };

export type HealthResponse = { status: 'ok' };

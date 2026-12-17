import type { TestStatus, Totals } from '@trd/shared';

/** One JUnit file, parsed and normalized (see docs/ai/spec.md section 2). */
export type ParsedReport = Totals & {
  /** Sum of the suite durations. */
  durationMs: number;
  /** Earliest suite timestamp in the file, or null if none is present. */
  sourceTimestamp: Date | null;
  suites: ParsedSuite[];
};

export type ParsedSuite = Totals & {
  /** Nested suites are flattened: "Outer / Inner". */
  name: string;
  timestamp: Date | null;
  hostname: string | null;
  durationMs: number;
  testCases: ParsedTestCase[];
};

export type ParsedTestCase = {
  name: string;
  classname: string;
  testKey: string;
  status: TestStatus;
  durationMs: number;
  failureMessage: string | null;
  failureType: string | null;
  failureDetails: string | null;
};

import type { Db } from '../db/client.js';
import type { Run } from '../generated/prisma/client.js';
import type { PreparedRun } from './prepare.js';

export type StoredRun = { run: Run; reportCount: number };

/** Writes a prepared run with its raw reports, suites and test cases in one transaction. */
export async function saveRun(db: Db, prepared: PreparedRun): Promise<StoredRun> {
  return db.$transaction(
    async (tx) => {
      const { reports, ...totals } = prepared;
      const run = await tx.run.create({ data: totals });

      for (const report of reports) {
        const { parsed, ...raw } = report;
        const storedReport = await tx.rawReport.create({ data: { ...raw, runId: run.id } });

        for (const { testCases, ...suite } of parsed.suites) {
          const storedSuite = await tx.suite.create({
            data: { ...suite, runId: run.id, reportId: storedReport.id },
          });
          if (testCases.length > 0) {
            await tx.testCase.createMany({
              data: testCases.map((t) => ({ ...t, runId: run.id, suiteId: storedSuite.id })),
            });
          }
        }
      }

      return { run, reportCount: reports.length };
    },
    // Large uploads (many files, thousands of test cases) need more than the 5 s default.
    { timeout: 60_000 },
  );
}

import type { DuplicateOf, Page, RawReportMeta, RunDetail, RunSummary, TestCaseDto, TestStatus } from '@trd/shared';
import type { Db } from '../db/client.js';
import { AppError } from '../errors.js';
import { Prisma } from '../generated/prisma/client.js';

const { join, sql } = Prisma;
import { toRunSummary } from './summary.js';

const rawReportMetaSelect = { id: true, filename: true, sizeBytes: true, sha256: true } as const;

export function runNotFound(runId: string): AppError {
  return new AppError(404, 'NOT_FOUND', `Run ${runId} not found`);
}

/** Run history, newest first. */
export async function listRuns(db: Db, { limit, offset }: { limit: number; offset: number }): Promise<Page<RunSummary>> {
  const [runs, total] = await Promise.all([
    db.run.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: limit,
      include: { _count: { select: { reports: true } } },
    }),
    db.run.count(),
  ]);
  return {
    items: runs.map(({ _count, ...run }) => toRunSummary(run, _count.reports)),
    total,
    limit,
    offset,
  };
}

/** One run with its suites (by name) and raw report metadata (upload order). Throws 404. */
export async function getRunDetail(db: Db, runId: string): Promise<RunDetail> {
  const run = await db.run.findUnique({
    where: { id: runId },
    include: {
      suites: { orderBy: [{ name: 'asc' }, { id: 'asc' }] },
      reports: { select: rawReportMetaSelect, orderBy: { id: 'asc' } },
    },
  });
  if (!run) throw runNotFound(runId);

  const { suites, reports: reportMeta, ...summary } = run;
  const reports = await Promise.all(
    reportMeta.map(async (report) => ({ ...report, duplicateOf: await findDuplicateOf(db, run, report.sha256) })),
  );
  return {
    ...toRunSummary(summary, reports.length),
    suites: suites.map((s) => ({
      id: s.id,
      name: s.name,
      timestamp: s.timestamp?.toISOString() ?? null,
      hostname: s.hostname,
      tests: s.tests,
      passed: s.passed,
      failed: s.failed,
      errors: s.errors,
      skipped: s.skipped,
      durationMs: s.durationMs,
    })),
    reports,
  };
}

/**
 * The earliest run before `run` that holds a file with the same bytes, or null.
 * "Before" follows the run list order: createdAt, then id. Pointing at the
 * earliest copy means every re-upload of a file links to the original.
 */
export async function findDuplicateOf(
  db: Db,
  run: { id: string; createdAt: Date },
  sha256: string,
): Promise<DuplicateOf | null> {
  const original = await db.rawReport.findFirst({
    where: {
      sha256,
      run: { OR: [{ createdAt: { lt: run.createdAt } }, { createdAt: run.createdAt, id: { lt: run.id } }] },
    },
    orderBy: [{ run: { createdAt: 'asc' } }, { runId: 'asc' }, { id: 'asc' }],
    select: { filename: true, run: { select: { id: true, label: true, createdAt: true } } },
  });
  if (!original) return null;
  return {
    runId: original.run.id,
    runLabel: original.run.label,
    runCreatedAt: original.run.createdAt.toISOString(),
    filename: original.filename,
  };
}

export async function assertRunExists(db: Db, runId: string): Promise<void> {
  const run = await db.run.findUnique({ where: { id: runId }, select: { id: true } });
  if (!run) throw runNotFound(runId);
}

export type TestCaseFilters = {
  statuses?: TestStatus[];
  suiteId?: string;
  /** Case-insensitive (ASCII) substring of name or classname. */
  q?: string;
  limit: number;
  offset: number;
};

/**
 * Test cases of a run, ordered by severity (error, failed, skipped, passed),
 * then suite name, then test name. Raw SQL because Prisma cannot sort by a
 * custom status order. All values are bound parameters.
 */
export async function listTestCases(db: Db, runId: string, filters: TestCaseFilters): Promise<Page<TestCaseDto>> {
  await assertRunExists(db, runId);

  const conditions = [sql`t."runId" = ${runId}`];
  if (filters.statuses && filters.statuses.length > 0) {
    conditions.push(sql`t."status" IN (${join(filters.statuses)})`);
  }
  if (filters.suiteId) conditions.push(sql`t."suiteId" = ${filters.suiteId}`);
  const q = filters.q?.trim();
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(sql`(t."name" LIKE ${pattern} ESCAPE '\\' OR t."classname" LIKE ${pattern} ESCAPE '\\')`);
  }
  const where = join(conditions, ' AND ');

  const [items, [count]] = await Promise.all([
    db.$queryRaw<TestCaseDto[]>`
      SELECT t."id", t."suiteId", s."name" AS "suiteName", t."name", t."classname", t."testKey",
             t."status", t."durationMs", t."failureMessage", t."failureType", t."failureDetails"
      FROM "TestCase" t JOIN "Suite" s ON s."id" = t."suiteId"
      WHERE ${where}
      ORDER BY CASE t."status" WHEN 'error' THEN 0 WHEN 'failed' THEN 1 WHEN 'skipped' THEN 2 ELSE 3 END,
               s."name", t."name", t."id"
      LIMIT ${filters.limit} OFFSET ${filters.offset}`,
    db.$queryRaw<[{ total: number | bigint }]>`
      SELECT COUNT(*) AS "total" FROM "TestCase" t WHERE ${where}`,
  ]);

  return {
    items: items.map((row) => ({ ...row, durationMs: Number(row.durationMs) })),
    total: Number(count?.total ?? 0),
    limit: filters.limit,
    offset: filters.offset,
  };
}

export async function listRawReports(db: Db, runId: string): Promise<RawReportMeta[]> {
  await assertRunExists(db, runId);
  return db.rawReport.findMany({ where: { runId }, select: rawReportMetaSelect, orderBy: { id: 'asc' } });
}

/** The stored XML of one report of a run. Throws 404 if the run or report is unknown. */
export async function getRawReport(db: Db, runId: string, reportId: string): Promise<{ filename: string; xml: string }> {
  await assertRunExists(db, runId);
  const report = await db.rawReport.findFirst({
    where: { id: reportId, runId },
    select: { filename: true, xml: true },
  });
  if (!report) throw new AppError(404, 'NOT_FOUND', `Report ${reportId} not found in run ${runId}`);
  return report;
}

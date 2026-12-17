import type { FastifyInstance } from 'fastify';
import type { Page, RawReportMeta, RunDetail, RunSummary, TestCaseDto, TestStatus } from '@trd/shared';
import type { Db } from '../db/client.js';
import { AppError } from '../errors.js';
import {
  errorSchema,
  pagingQuerystring,
  rawReportListSchema,
  runDetailSchema,
  runIdParams,
  runPageSchema,
  runSummarySchema,
  testCasePageSchema,
} from '../http/schemas.js';
import { getRawReport, getRunDetail, listRawReports, listRuns, listTestCases } from '../runs/read.js';
import { prepareRun, safeFilename, type UploadedFile } from '../runs/prepare.js';
import { saveRun } from '../runs/repository.js';
import { toRunSummary } from '../runs/summary.js';

export type RunsRoutesOptions = {
  db: Db;
  maxFileBytes: number;
};

export async function runsRoutes(app: FastifyInstance, { db, maxFileBytes }: RunsRoutesOptions): Promise<void> {
  app.post(
    '/api/runs',
    {
      schema: {
        summary: 'Upload one or more JUnit XML files as a new run',
        consumes: ['multipart/form-data'],
        response: { 201: runSummarySchema, '4xx': errorSchema },
      },
    },
    async (request, reply): Promise<RunSummary> => {
      const files: UploadedFile[] = [];
      let label: string | null = null;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          if (part.fieldname !== 'files') {
            throw new AppError(400, 'VALIDATION_ERROR', `Unexpected file field "${part.fieldname}": send files in "files"`);
          }
          let bytes: Buffer;
          try {
            bytes = await part.toBuffer();
          } catch (err) {
            if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
              throw new AppError(
                413,
                'FILE_TOO_LARGE',
                `${safeFilename(part.filename)} is larger than the ${formatBytes(maxFileBytes)} limit`,
              );
            }
            throw err;
          }
          files.push({ filename: part.filename, contentType: part.mimetype, bytes });
        } else if (part.fieldname === 'label') {
          if (part.valueTruncated) throw new AppError(400, 'VALIDATION_ERROR', 'label is too long');
          label = String(part.value);
        }
        // Other text fields are ignored.
      }

      const stored = await saveRun(db, prepareRun(files, label));
      reply.code(201).header('location', `/api/runs/${stored.run.id}`);
      return toRunSummary(stored.run, stored.reportCount);
    },
  );

  app.get<{ Querystring: { limit: number; offset: number } }>(
    '/api/runs',
    {
      schema: {
        summary: 'Run history, newest first',
        querystring: { type: 'object', properties: pagingQuerystring(20, 100) },
        response: { 200: runPageSchema, '4xx': errorSchema },
      },
    },
    async (request): Promise<Page<RunSummary>> => listRuns(db, request.query),
  );

  app.get<{ Params: { runId: string } }>(
    '/api/runs/:runId',
    {
      schema: {
        summary: 'One run with its suites and raw reports',
        params: runIdParams,
        response: { 200: runDetailSchema, '4xx': errorSchema },
      },
    },
    async (request): Promise<RunDetail> => getRunDetail(db, request.params.runId),
  );

  app.get<{
    Params: { runId: string };
    Querystring: { status?: string; suiteId?: string; q?: string; limit: number; offset: number };
  }>(
    '/api/runs/:runId/tests',
    {
      schema: {
        summary: 'Test cases of a run: errors and failures first, filterable',
        params: runIdParams,
        querystring: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              pattern: STATUS_LIST_PATTERN,
              description: 'Comma-separated statuses, e.g. failed,error',
            },
            suiteId: { type: 'string' },
            q: { type: 'string', maxLength: 200, description: 'Substring of test name or classname' },
            ...pagingQuerystring(100, 500),
          },
        },
        response: { 200: testCasePageSchema, '4xx': errorSchema },
      },
    },
    async (request): Promise<Page<TestCaseDto>> => {
      const { status, ...filters } = request.query;
      const statuses = status ? [...new Set(status.split(','))] as TestStatus[] : undefined;
      return listTestCases(db, request.params.runId, { ...filters, statuses });
    },
  );

  app.get<{ Params: { runId: string }; Querystring: { reportId?: string } }>(
    '/api/runs/:runId/raw',
    {
      schema: {
        summary: 'Raw reports of a run; with reportId, the original XML file',
        description:
          'Without reportId: JSON list of report metadata. With reportId: the uploaded file, ' +
          'byte-for-byte, as application/xml (Content-Disposition: attachment).',
        params: runIdParams,
        querystring: { type: 'object', properties: { reportId: { type: 'string' } } },
        response: { 200: rawReportListSchema, '4xx': errorSchema },
      },
    },
    async (request, reply): Promise<{ items: RawReportMeta[] } | string> => {
      const { runId } = request.params;
      const { reportId } = request.query;
      if (reportId === undefined) return { items: await listRawReports(db, runId) };

      const report = await getRawReport(db, runId, reportId);
      reply
        .type('application/xml; charset=utf-8')
        .header('content-disposition', contentDisposition(report.filename));
      return report.xml;
    },
  );
}

const STATUS = '(passed|failed|error|skipped)';
const STATUS_LIST_PATTERN = `^${STATUS}(,${STATUS})*$`;

/** attachment header with an ASCII fallback and an RFC 5987 UTF-8 file name. */
export function contentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${bytes / (1024 * 1024)} MB` : `${bytes} bytes`;
}

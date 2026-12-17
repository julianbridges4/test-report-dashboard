import type { FastifyInstance } from 'fastify';
import type { RunSummary } from '@trd/shared';
import type { Db } from '../db/client.js';
import { AppError } from '../errors.js';
import { errorSchema, runSummarySchema } from '../http/schemas.js';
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
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${bytes / (1024 * 1024)} MB` : `${bytes} bytes`;
}

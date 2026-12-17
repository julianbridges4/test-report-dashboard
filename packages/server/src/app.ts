import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import multipart from '@fastify/multipart';
import type { Db } from './db/client.js';
import { registerErrorHandling } from './http/errors.js';
import { healthRoutes } from './routes/health.js';
import { runsRoutes } from './routes/runs.js';

export type AppOptions = {
  db: Db;
  logger?: FastifyServerOptions['logger'];
  /** Upload limits; defaults follow docs/ai/spec.md. */
  upload?: { maxFileBytes?: number; maxFiles?: number };
};

export const DEFAULT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_FILES = 20;

/**
 * Builds the Fastify app without listening, so tests can use `app.inject()`.
 */
export async function buildApp({ db, logger = false, upload = {} }: AppOptions): Promise<FastifyInstance> {
  const maxFileBytes = upload.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxFiles = upload.maxFiles ?? DEFAULT_MAX_FILES;

  const app = Fastify({ logger });
  registerErrorHandling(app);

  await app.register(multipart, {
    limits: { fileSize: maxFileBytes, files: maxFiles, fields: 10, fieldSize: 4096, parts: maxFiles + 10 },
  });
  await app.register(healthRoutes);
  await app.register(runsRoutes, { db, maxFileBytes });

  return app;
}

import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import multipart from '@fastify/multipart';
import type { Db } from './db/client.js';
import { registerErrorHandling } from './http/errors.js';
import { DEFAULT_MAX_FILE_BYTES, DEFAULT_MAX_FILES } from './http/limits.js';
import { registerOpenApi } from './http/openapi.js';
import { healthRoutes } from './routes/health.js';
import { runsRoutes } from './routes/runs.js';
import { testsRoutes } from './routes/tests.js';

export { DEFAULT_MAX_FILE_BYTES, DEFAULT_MAX_FILES };

export type AppOptions = {
  db: Db;
  logger?: FastifyServerOptions['logger'];
  /** Upload limits; defaults follow docs/ai/spec.md. */
  upload?: { maxFileBytes?: number; maxFiles?: number };
};

/**
 * Builds the Fastify app without listening, so tests can use `app.inject()`.
 */
export async function buildApp({ db, logger = false, upload = {} }: AppOptions): Promise<FastifyInstance> {
  const maxFileBytes = upload.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxFiles = upload.maxFiles ?? DEFAULT_MAX_FILES;

  const app = Fastify({ logger });
  registerErrorHandling(app);
  await registerOpenApi(app);

  await app.register(multipart, {
    limits: { fileSize: maxFileBytes, files: maxFiles, fields: 10, fieldSize: 4096, parts: maxFiles + 10 },
  });
  await app.register(healthRoutes);
  await app.register(runsRoutes, { db, maxFileBytes });
  await app.register(testsRoutes, { db });

  return app;
}

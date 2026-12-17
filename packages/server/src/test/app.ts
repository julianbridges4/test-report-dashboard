import type { FastifyInstance } from 'fastify';
import { buildApp, type AppOptions } from '../app.js';
import type { Db } from '../db/client.js';
import { createTestDb } from './db.js';

export type TestApp = { app: FastifyInstance; db: Db; close: () => Promise<void> };

/** A fully wired app on a fresh temp database. Call close() after each test. */
export async function createTestApp(options: Omit<AppOptions, 'db'> = {}): Promise<TestApp> {
  const { db, cleanup } = createTestDb();
  const app = await buildApp({ ...options, db });
  return {
    app,
    db,
    close: async () => {
      await app.close();
      await cleanup();
    },
  };
}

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

export type UploadFile = { filename: string; content: string | Uint8Array; field?: string; type?: string };

/** POSTs files (and optional label) to /api/runs as multipart, like a browser would. */
export function postRun(app: FastifyInstance, files: UploadFile[], fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const f of files) {
    form.append(f.field ?? 'files', new Blob([f.content], { type: f.type ?? 'application/xml' }), f.filename);
  }
  return app.inject({ method: 'POST', url: '/api/runs', payload: form });
}

/**
 * Uploads one XML document as a run and returns its id. `createdAt` pins the
 * upload time so ordering assertions don't depend on the clock.
 */
export async function seedRun(
  t: TestApp,
  xml: string,
  { label, createdAt, filename = 'results.xml' }: { label?: string; createdAt?: string; filename?: string } = {},
): Promise<string> {
  const res = await postRun(t.app, [{ filename, content: xml }], label ? { label } : {});
  if (res.statusCode !== 201) throw new Error(`seed upload failed: ${res.statusCode} ${res.body}`);
  const id = (res.json() as { id: string }).id;
  if (createdAt) await t.db.run.update({ where: { id }, data: { createdAt: new Date(createdAt) } });
  return id;
}

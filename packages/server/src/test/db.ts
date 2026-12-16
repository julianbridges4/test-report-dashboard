import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { createDb, type Db } from '../db/client.js';

const migrationsDir = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));

/**
 * Creates a fresh SQLite file in a temp dir, applies every migration in
 * prisma/migrations in order, and returns a client for it. Never touches dev.db.
 */
export function createTestDb(): { db: Db; cleanup: () => Promise<void> } {
  const dir = mkdtempSync(join(tmpdir(), 'trd-test-'));
  const file = join(dir, 'test.db');

  const sqlite = new Database(file);
  for (const name of readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()) {
    sqlite.exec(readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'));
  }
  sqlite.close();

  const db = createDb(`file:${file}`);
  return {
    db,
    cleanup: async () => {
      await db.$disconnect();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

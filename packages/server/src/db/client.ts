import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

export type Db = PrismaClient;

/** Local default: packages/server/dev.db (relative to the server package). */
export const DEFAULT_DATABASE_URL = 'file:./dev.db';

/** Creates a Prisma client for a SQLite database URL (`file:...` or `:memory:`). */
export function createDb(url: string = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL): Db {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

import { defineConfig } from 'prisma/config';

// DATABASE_URL is read from the environment (Docker/CI set it explicitly).
// Locally it defaults to a SQLite file in this package: packages/server/dev.db.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? 'file:./dev.db' },
});

import { buildApp } from './app.js';
import { createDb } from './db/client.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

const db = createDb();
const app = await buildApp({ db, logger: true });
app.addHook('onClose', () => db.$disconnect());

try {
  await app.listen({ port, host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

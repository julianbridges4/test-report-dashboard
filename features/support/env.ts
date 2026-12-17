import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AfterAll, BeforeAll, setDefaultTimeout } from '@cucumber/cucumber';
import { chromium, type Browser } from '@playwright/test';
import type { FastifyInstance } from 'fastify';
import { build, preview, type PreviewServer } from 'vite';
import { buildApp } from '../../packages/server/src/app.js';
import type { Db } from '../../packages/server/src/db/client.js';
import { createTestDb } from '../../packages/server/src/test/db.js';

/**
 * The system under test, started once for the whole run:
 * - the real Fastify API on a random port with a fresh SQLite database
 *   (the committed migrations applied to a temp file);
 * - the real web app, built with Vite and served by `vite preview`, which
 *   proxies /api to that API;
 * - one headless Chromium.
 * Each scenario empties the database (see hooks.ts), so scenarios are independent.
 */
export type TestEnv = {
  apiUrl: string;
  webUrl: string;
  db: Db;
  browser: Browser;
};

let env: TestEnv | undefined;
let api: FastifyInstance | undefined;
let web: PreviewServer | undefined;
let cleanupDb: (() => Promise<void>) | undefined;
let webOutDir: string | undefined;

export function testEnv(): TestEnv {
  if (!env) throw new Error('Test environment is not started');
  return env;
}

setDefaultTimeout(20_000);

const webRoot = fileURLToPath(new URL('../../packages/web', import.meta.url));

BeforeAll({ timeout: 180_000 }, async function () {
  const { db, cleanup } = createTestDb();
  cleanupDb = cleanup;
  api = await buildApp({ db });
  const apiUrl = await api.listen({ port: 0, host: '127.0.0.1' });

  webOutDir = mkdtempSync(join(tmpdir(), 'trd-web-'));
  const configFile = join(webRoot, 'vite.config.ts');
  await build({ root: webRoot, configFile, logLevel: 'warn', build: { outDir: webOutDir, emptyOutDir: true } });
  web = await preview({
    root: webRoot,
    configFile,
    logLevel: 'warn',
    build: { outDir: webOutDir },
    preview: { host: '127.0.0.1', port: 0, strictPort: false, proxy: { '/api': apiUrl } },
  });
  const webUrl = web.resolvedUrls?.local[0]?.replace(/\/$/, '');
  if (!webUrl) throw new Error('vite preview did not report its URL');

  const browser = await chromium.launch();
  env = { apiUrl, webUrl, db, browser };
});

AfterAll({ timeout: 30_000 }, async function () {
  await env?.browser.close();
  await new Promise<void>((resolve) => (web ? web.httpServer.close(() => resolve()) : resolve()));
  await api?.close();
  await cleanupDb?.();
  if (webOutDir) rmSync(webOutDir, { recursive: true, force: true });
});

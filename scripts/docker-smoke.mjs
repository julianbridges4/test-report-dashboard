// Builds the Docker images, starts the stack and checks that it works:
// health, the SPA and a deep link through nginx, the API docs page, an upload
// through /api, and that the run survives a restart (the data volume). Always
// tears down after.
//
// Uses its own Compose project ("trd-smoke") and port, so it never touches the
// stack or data from a normal `docker compose up`.
// Usage: npm run docker:smoke   (SMOKE_PORT=... to change the port, default 8089)
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const port = process.env.SMOKE_PORT ?? '8089';
const base = `http://127.0.0.1:${port}`;
const project = 'trd-smoke';
const env = { ...process.env, WEB_PORT: port };
const fixture = new URL('../features/fixtures/all_passing.xml', import.meta.url);

function compose(...args) {
  console.log(`> docker compose ${args.join(' ')}`);
  const result = spawnSync('docker', ['compose', '-p', project, ...args], { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`docker compose ${args[0]} exited with ${result.status}`);
}

/** Polls a URL until it answers 200, or fails after `timeoutMs`. */
async function waitFor(path, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(base + path);
      if (res.ok) return res;
      last = `HTTP ${res.status}`;
    } catch (err) {
      last = err.cause?.code ?? err.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${path} did not answer 200 within ${timeoutMs / 1000}s (last: ${last})`);
}

function check(condition, message) {
  if (!condition) throw new Error(`Check failed: ${message}`);
  console.log(`  ok  ${message}`);
}

async function listRuns() {
  return (await (await waitFor('/api/runs')).json()).items;
}

let failed = false;
try {
  compose('down', '-v', '--remove-orphans'); // leftovers from an interrupted run
  compose('up', '--build', '--detach', '--wait');

  const health = await (await waitFor('/api/health')).json();
  check(health.status === 'ok', 'GET /api/health returns {"status":"ok"}');

  const home = await (await waitFor('/')).text();
  check(home.includes('<div id="root"'), 'GET / serves the web app');
  const deep = await (await waitFor('/runs')).text();
  check(deep === home, 'GET /runs (a client-side route) serves the same index.html');

  // Proxied by nginx to the API, not caught by the SPA fallback.
  const docs = await (await waitFor('/api/docs')).text();
  check(docs.includes('swagger-ui') && docs !== home, 'GET /api/docs serves the Swagger UI');
  const docsJs = await waitFor('/api/docs/static/swagger-initializer.js');
  check(/javascript/.test(docsJs.headers.get('content-type') ?? ''), 'GET /api/docs/static/* serves the UI scripts');

  const form = new FormData();
  form.append('label', 'docker smoke');
  form.append('files', new Blob([readFileSync(fixture)], { type: 'application/xml' }), 'all_passing.xml');
  const upload = await fetch(`${base}/api/runs`, { method: 'POST', body: form });
  const run = await upload.json();
  check(upload.status === 201 && run.tests === 5 && run.passed === 5, 'POST /api/runs stores an upload (5 passed)');

  compose('restart');
  const runs = await listRuns();
  check(runs.some((r) => r.id === run.id), 'the run is still stored after a restart');
} catch (err) {
  failed = true;
  console.error(`\n${err.message}\n`);
  spawnSync('docker', ['compose', '-p', project, 'logs', '--tail', '50'], { stdio: 'inherit', env });
} finally {
  try {
    compose('down', '-v', '--remove-orphans');
  } catch (err) {
    console.error(err.message);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log('\nDocker smoke test passed.');

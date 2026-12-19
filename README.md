# test-report-dashboard
A reporting dashboard web app for receiving, storing, and displaying test results.

Upload JUnit XML files and each upload becomes a stored run. You can then
browse the run history, dig into failures, and follow any single test across
runs to spot regressions and flaky tests. The same data is available through a
documented REST API.

## Screenshots

**Run history:** every upload is kept. The chart shows failing tests per run.

![Run history with a chart of failing tests per run and a table of runs](docs/screenshots/run-history.png)

**Run detail:** totals, a status breakdown, the failures first, then suites and
the original XML files. Files that an earlier run already holds are flagged
with a link to that run.

![Run detail page with stat tiles, a status bar, failures, suites and raw reports](docs/screenshots/run-detail.png)

**Test explorer:** filter by status or suite, search by name, and expand a
failure to see its message and stack trace. Filters are kept in the URL.

![Test explorer filtered to errors and failures, with one failure expanded](docs/screenshots/test-explorer.png)

**Test history:** one test across runs, with its pass rate, last failure, a
status strip and its duration over time. Tests that keep flipping between pass
and fail are flagged as flaky.

![History of a flaky test across six runs](docs/screenshots/test-history.png)

<details>
<summary>Upload errors and dark mode</summary>

An invalid file is rejected with a message under that file, and nothing from
the upload is stored.

![Upload page showing an error for a truncated XML file](docs/screenshots/upload-error.png)

The app follows the system's light or dark setting.

![Run detail page in dark mode](docs/screenshots/run-detail-dark.png)

</details>

## Run with Docker

Needs Docker Desktop (or Docker Engine with the Compose plugin).

```sh
docker compose up --build
```

Then open <http://localhost:8080>. The REST API is served from the same port
under `/api`. Interactive API docs (Swagger UI) are at
<http://localhost:8080/api/docs>, and the OpenAPI document is at
<http://localhost:8080/api/openapi.json>. To use another port, set `WEB_PORT`
(for example `WEB_PORT=9000 docker compose up --build`).

The stack has two containers:

- **api**: the Fastify server. On start it applies any pending database
  migrations, then serves the API. Runs are stored in SQLite inside the
  `trd-data` volume, so they survive restarts and rebuilds.
- **web**: nginx serving the built React app. It forwards `/api` requests to
  the api container and sends every other path to the app, so links such as
  `/runs/<id>` open directly.

```sh
docker compose down      # stop; stored runs are kept
docker compose down -v   # stop and delete all stored runs
```

The first build downloads the base images and installs dependencies, so it
takes several minutes. Later builds reuse the cache.

## Use the app

Sample JUnit files are in [`features/fixtures/`](features/fixtures/). For a
quick tour:

1. **Upload.** Open **Upload**, choose `mixed_results.xml` and
   `second_module.xml` (several files make one run), give it a label such as
   `nightly #1`, and press **Upload**. You land on the new run.
2. **Read the run.** The tiles and bar show the totals. Failures are listed
   first, with errors before failures. Download a raw report at the bottom.
3. **Explore the tests.** **Explore all tests** opens the test explorer. Filter
   by status or suite, search by name, and click a failed test's name to see its
   message and stack trace. The URL keeps the filters, so you can reload or share it.
4. **Follow a test.** Click a test's name in the failures list (or **History** in
   the explorer) to see it across runs. Upload `flaky_run_1.xml` to
   `flaky_run_4.xml` one by one, then open `LoginTests` › `rejects expired
   session`: it is flagged as **Flaky**.
5. **See the trend.** **Runs** lists every upload, newest first, with a chart of
   failing tests per run.

A malformed or non-JUnit file (try `malformed.xml` or `not_junit.xml`) is
rejected with a message under that file, and nothing from that upload is
stored. Uploading the same file again is allowed: the new run is flagged with a
link to the run that first had it.

### The API

Every page is built on a REST API under `/api`, documented by an OpenAPI 3.1
document at `/api/openapi.json`. To browse it and try requests in the
browser, open the Swagger UI at `/api/docs`:

![Swagger UI at /api/docs with GET /api/runs run through "Try it out", showing the request and the JSON response](docs/screenshots/api-docs.png)

Or use curl. These examples use the Docker stack (with `npm run dev`, use
`http://localhost:3000` instead):

```sh
# Upload two files as one run (PowerShell: write curl.exe, not curl)
curl -F "files=@features/fixtures/mixed_results.xml" \
     -F "files=@features/fixtures/second_module.xml" \
     -F "label=nightly #1" http://localhost:8080/api/runs

curl "http://localhost:8080/api/runs?limit=5"                          # run history, newest first
curl "http://localhost:8080/api/runs/<runId>"                          # one run, with suites and files
curl "http://localhost:8080/api/runs/<runId>/tests?status=failed,error" # its failing tests
curl "http://localhost:8080/api/tests/history?testKey=LoginTests::rejects%20expired%20session"
```

Errors always have the shape `{ "error": { "code": "...", "message": "..." } }`.
The full contract is in [`docs/ai/spec.md`](docs/ai/spec.md) section 4.

## Build and run without Docker

Needs Node 22 (see `.nvmrc`).

```sh
npm install     # all workspaces; also generates the Prisma client
npm run dev     # API on :3000 and web app on http://localhost:5173 (proxies /api)
npm run build   # production build of shared, server and web
```

`npm run dev` applies the database migrations first. Runs are stored in
`packages/server/dev.db` (set `DATABASE_URL` to use another SQLite file).

## Test

```sh
npm test                        # 248 unit, route and component tests (Vitest)
npx playwright install chromium # once per machine, for the feature tests
npm run test:features           # 54 Gherkin scenarios against the real API and built app
npm run docker:smoke            # builds the Docker images and checks the running stack
npm run typecheck               # TypeScript, strict, every workspace
npm run lint                    # ESLint
```

`npm run test:features` writes an HTML report to `reports/cucumber-report.html`,
with a screenshot of any failed browser scenario. GitHub Actions runs all of
this on every push and pull request. [`TESTING.md`](TESTING.md) explains the
strategy.

## Project layout

```
packages/shared   API types shared by server and web
packages/server   Fastify API, JUnit parser, Prisma + SQLite
packages/web      React app (Vite)
features/         Gherkin acceptance tests, steps and sample JUnit files
docs/ai/          AI context: spec and how the app was built with AI
```

## Documentation

- [`DESIGN.md`](DESIGN.md): architecture, the tech stack and why it was chosen.
- [`TESTING.md`](TESTING.md): the testing strategy and how to run each level.
- [`docs/ai/spec.md`](docs/ai/spec.md): requirements, JUnit parsing rules, data
  model, API and pages.
- [`docs/ai/README.md`](docs/ai/README.md): how the app was built with AI coding
  agents, and the context files they used.
- [`CLAUDE.md`](CLAUDE.md): the instructions the coding agent works from
  (stack, conventions, all commands).
- [`features/`](features/): acceptance criteria in Gherkin.

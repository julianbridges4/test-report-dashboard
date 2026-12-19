# Testing

The project has two levels of automated tests:

| Level | Tool | What it proves | Count (Dec 2026) |
|---|---|---|---|
| Unit, route and component | Vitest (+ React Testing Library) | Each rule and each page behaves as specified, in isolation | 248 tests: shared 2, server 164, web 82 |
| Feature (acceptance) | Cucumber.js (Gherkin) + Playwright | The real API and the real built web app work together the way a user expects | 54 scenarios, 440 steps |

Both levels run in CI on every push to `main` and on every pull request,
together with a smoke test of the Docker images.

## Running the tests

```sh
npm test                         # all Vitest suites (about 20 s)
npm test -w packages/server      # one workspace
npm run test:features            # all Cucumber scenarios (about 20 s after the first build)
npm run test:features -- features/upload_results.feature      # one feature
npm run test:features -- features/upload_results.feature:11   # one scenario, by line
npm run test:features -- --dry-run                            # list undefined or ambiguous steps
npm run docker:smoke             # build and check the Docker images (needs Docker running)
```

The feature tests need Playwright's Chromium once per machine:
`npx playwright install chromium`.

`npm run typecheck`, `npm run lint` and `npm run db:check` (migrations match
`schema.prisma`) are not tests, but CI runs them in the same job, and a change
should pass them too.

## Unit, route and component tests (Vitest)

Test files sit next to the code they test, as `*.test.ts(x)`.

### Server (`packages/server`)

**Pure logic, no database:**

| File | Covers |
|---|---|
| `junit/parse.test.ts` | Every parsing rule in spec section 2: both root forms, nested suite flattening and naming, status precedence, failure details and CDATA, seconds → ms, suite and report durations, timestamps, recomputed counts, malformed and non-JUnit input, and "billion laughs" entity expansion. |
| `runs/prepare.test.ts` | Combining several files into one run, exact copies with size and `sha256` (BOM kept), label trimming and length limit, file name shortening, invalid UTF-8, and mapping parser errors to HTTP status and code with the file name in the message. |
| `runs/summary.test.ts` | Pass rate (including 0 denominators) and the `RunSummary` DTO. |
| `tests/stats.test.ts` | Pass rate, runs seen, last failure, and the flaky rule (window of 10, skips ignored, one switch vs two). |

**Routes, through the real app and a real database.** Route tests build the
app with `createTestApp()` (`src/test/app.ts`) and send requests with Fastify's
`app.inject()`, so no port is opened. Each test gets a fresh SQLite file from
`createTestDb()` (`src/test/db.ts`), which applies the committed migrations to a
temp directory. The development database is never touched.

| File | Covers |
|---|---|
| `routes/runs.test.ts` | `POST /api/runs`: accepted uploads (stored rows, file kept byte-for-byte including a BOM, several files in one run, identical re-uploads, directories stripped from file names), every rejection code in the upload validation table, upload limits (with small limits passed to `buildApp()`), and a check that a rejected upload stores nothing. |
| `routes/runs.read.test.ts` | Run list order and paging, run detail, duplicate file flagging (earliest copy, renamed files, ties in upload time), test case filters (status, suite, search with literal `%` and `_`), severity ordering, raw report list and byte-for-byte download with `Content-Disposition`, and 404s. |
| `routes/tests.test.ts` | `GET /api/tests/history`: newest first, pass rate, last failure and flaky flag, runs without the test left out, `limit` applied to entries but not stats, 404. |
| `app.test.ts` | Health check and the error shape for unknown routes. |
| `http/openapi.test.ts` | The OpenAPI document lists every route (and not the Swagger UI's own routes). A new route must be added here. The Swagger UI page and its scripts are served at `/api/docs`, showing the same document. |
| `db/schema.test.ts` | The committed migrations: a run is stored with all its rows, tests are found across runs by `testKey`, and deleting a run with results is refused (append-only history). |

Tests that depend on order pin `createdAt` with `seedRun(..., { createdAt })`
instead of relying on the clock.

### Shared (`packages/shared`)

`index.test.ts` covers `testKey()` and the list of statuses.

### Web (`packages/web`)

Component tests run in jsdom with React Testing Library.

- **Page tests** (`pages/*.test.tsx`, `App.test.tsx`) render the **whole app**
  at a URL with `await renderApp(url)` (`src/test/render.tsx`), so routing,
  layout and URL state are tested together with the page. Pages are
  lazy-loaded. `render.tsx` imports them all in a `beforeAll` hook with a
  60 s timeout, because that first import is slow in jsdom and counted
  against the first test's 5 s limit when the test itself awaited it.
  `renderApp` resolves once the route's page has replaced the
  "Loading page…" fallback. A test that clicks
  through to another page waits for the URL with `waitFor`. They mock the API
  module, not `fetch`:
  `vi.mock('../api/client', ...)`, keeping the real `ApiRequestError`, with
  typed handles in `src/test/mockApi.ts` and sample data in
  `src/test/fixtures.ts`. They check loading, empty and error states, what is
  shown, and that filters and paging update the URL.
- `api/client.test.ts` is the one place that mocks `fetch`. It checks the
  request URLs and the mapping of error responses to `ApiRequestError`.
- `components/components.test.tsx` covers status badges, the segmented bar, the
  status strip, the trend chart (including its table view) and pagination.
- `lib/format.test.ts` covers duration, percent, byte and run title formatting.

Queries go by role, label and accessible name, as a user or screen reader would
find things. `data-testid` is used only for the router location probe.

## Feature tests (Cucumber + Playwright)

The `.feature` files in `features/` are the acceptance criteria, written in
Gherkin before the code. Each scenario is tagged `@ui` (drives a browser) or
`@api` (HTTP only).

| Feature file | Tag | Scenarios | Requirements |
|---|---|---|---|
| `upload_results.feature` | `@ui` | 10, with an outline for invalid files | R1 |
| `browse_run_history.feature` | `@ui` | 7 | R2, R4 |
| `inspect_failures.feature` | `@ui` | 8 | R2 |
| `test_history.feature` | `@ui` | 7 | R2, R5 |
| `results_api.feature` | `@api` | 15, with outlines for bad uploads and 404s | R1, R3, R4, R5 |

The full requirement-to-test mapping is in spec section 6.

### How the environment works

`features/support/env.ts` starts the system **once** for the whole run:

1. The real Fastify app from `buildApp()`, on a random port, with a fresh
   temporary SQLite database (the committed migrations applied).
2. The real web app, built with Vite into a temp folder and served by
   `vite preview`, which proxies `/api` to that API. Tests run against the
   production build, not the dev server.
3. One headless Chromium.

`hooks.ts` empties the database before **every** scenario, so scenarios don't
depend on each other or on order. Each `@ui` scenario gets its own browser
context. When a `@ui` scenario fails, a full-page screenshot is attached to the
HTML report at `reports/cucumber-report.html`.

### Writing steps

- **Given** steps seed data through the API (`world.seedRun()`), not by
  clicking through the UI, which keeps setup fast and focused.
- **When/Then** steps in `@ui` scenarios find elements by role, label or
  accessible name with the helpers in `features/support/ui.ts`. Text is read the
  way a screen reader reads it, leaving out `aria-hidden` icons.
- Waits use Playwright's auto-retrying `expect`, never fixed sleeps.
- One Gherkin phrase maps to one step definition. Reuse an existing phrase
  before adding a new one. Step files are split by area (`upload`, `runs`,
  `failures`, `history`, `api`, `common`).
- Cucumber runs in strict mode: an undefined or pending step fails the run.

### Fixtures

`features/fixtures/` holds the sample JUnit files the scenarios upload: passing,
mixed, nested and single-suite reports, a second module, four runs of a flaky
test, and malformed, non-JUnit and non-XML files. Spec section 7 lists the
exact contents each scenario relies on. Server unit tests use small inline XML
strings instead, so each test shows the input it checks.

## Docker smoke test

`npm run docker:smoke` (`scripts/docker-smoke.mjs`) builds both images, starts
the stack and checks it from outside, the way a user reaches it:

1. `GET /api/health` answers `{"status":"ok"}` through nginx.
2. `GET /` serves the web app, and `GET /runs` (a client-side route) serves the
   same `index.html`.
3. `GET /api/docs` serves the Swagger UI, not the web app, and its scripts
   under `/api/docs/static/` load, so nginx forwards them to the API.
4. `POST /api/runs` with `all_passing.xml` stores a run with 5 passed tests.
5. After `docker compose restart`, that run is still listed, so the data volume
   works.

It runs as its own Compose project (`trd-smoke`) on port 8089 (`SMOKE_PORT` to
change it), so it never touches the stack or data from a normal
`docker compose up`. It always removes its containers and volume at the end,
and prints the container logs if a check fails.

## Continuous integration

`.github/workflows/ci.yml` runs three jobs in parallel:

- **checks:** `db:check`, `typecheck`, `lint`, `npm test`, `build`.
- **features:** installs Chromium, runs `test:features`, and uploads `reports/`
  (with screenshots of any failed scenario) as a build artifact for 14 days.
- **docker:** `docker:smoke`.

CI calls the same npm scripts as a developer, so a change that passes locally
should pass in CI.

## Not covered by automated tests

- **Visual appearance** (layout, colours, dark mode) has no screenshot tests.
  The status colours were checked once with a palette validator (spec section 5).
- **Performance.** The upload storage timing in DESIGN.md was measured by hand,
  not by a test.

## Rules

- Every feature comes with tests: logic gets a Vitest test, and anything a user
  can see gets or updates a Gherkin scenario.
- Never skip, delete or weaken a test to make a build pass: no `.skip`, `.only`,
  `@ignore`/`@wip` tags, loosened assertions or deleted scenarios. Fix the code,
  or explain why the test is wrong.

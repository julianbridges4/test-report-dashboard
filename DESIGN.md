# Design

How the test report dashboard is built and why. The detailed rules (JUnit
parsing, validation codes, the data model, every endpoint and page) are in
[`docs/ai/spec.md`](docs/ai/spec.md). This document explains the shape of the
system and the decisions behind it, and links to the spec rather than repeating it.

## Overview

```
 browser ──► web (React SPA) ──/api──► server (Fastify) ──► SQLite (Prisma)
                 │                         │
                 └──── @trd/shared ────────┘   request/response types, TestStatus, testKey()
```

The repo is an npm workspaces monorepo with three packages:

| Package | Role |
|---|---|
| `@trd/shared` | API DTO types, the `TestStatus` union and the `testKey()` helper. No runtime dependencies. Server and web both import it, so an API type is defined exactly once. |
| `@trd/server` | Fastify REST API: upload, run history, run detail, test explorer queries, raw XML download, test history, health, the OpenAPI document and its Swagger UI. |
| `@trd/web` | React + Vite single-page app: run history, upload, run detail, test explorer, test history. |

## Tech stack and why

The guiding constraints: a reviewer must be able to run it with one command,
the API contract must be shared and documented without extra effort, and an AI
coding agent must get fast, strict feedback when it gets something wrong.

| Choice | Why | Trade-off accepted |
|---|---|---|
| **TypeScript everywhere** (Node 22, strict mode) | One language for frontend, backend and tests, so request and response types live once in `@trd/shared` and both sides are checked against them. Strict types catch an agent's mistakes at compile time rather than in a demo. | A build step, and some type plumbing for Prisma and Fastify schemas. |
| **npm workspaces** | Enough to share types between three packages. Nx or Turborepo would add a tool to learn for no gain at this size. | No build caching between packages. |
| **Fastify** (not Express) | Routes declare JSON schemas that validate requests, serialize responses *and* generate the OpenAPI document through `@fastify/swagger`, so the API docs can't drift from the code. `app.inject()` tests the whole app without opening a port. Streaming multipart uploads with per-file size limits are built in. | A smaller ecosystem than Express, and schemas are verbose. |
| **fast-xml-parser** | Pure JavaScript (no native build), fast, with a validator that reports line numbers. It does not expand nested entities, which defuses "billion laughs" files. | Its error messages need rewriting in places (see the unclosed-tag case in spec section 2). |
| **SQLite** (not Postgres) | No database server to install or start: the data is one file, which makes local setup, tests (a fresh file per test) and the demo trivial. The tool is single-user. | One writer at a time. Many concurrent uploads, or several API instances, would need Postgres. |
| **Prisma 7** | A typed client generated from the schema, and committed migrations that CI checks against the schema (`npm run db:check`). Moving to Postgres is mostly a provider change. | Prisma can't express every query: the test explorer's severity sort uses raw SQL (bound parameters only). `createMany` is slow for very large reports. |
| **React + Vite** | The most familiar UI stack, with a fast dev server that proxies `/api`. It builds to static files that nginx serves. The app is an internal dashboard with no SEO needs, so server rendering (Next.js) would add complexity for nothing. | Client-side rendering only. |
| **React Router v7** | Filters, search and paging live in the URL, so every view can be reloaded and shared. | Pinned to v7: v8 needs a newer Node 22 release. |
| **Recharts** | Charts as React components (SVG), with legends and tooltips built in, enough for the column and line charts this needs. | It is the largest dependency (382 kB), so the pages that use it are lazy-loaded. |
| **Plain CSS with design tokens** | Full control over light and dark mode and the checked status colours, with no framework to learn. | More hand-written CSS than a component library would need. |
| **Vitest + React Testing Library** | Shares Vite's config and runs fast. Testing Library queries by role and label, so tests also check accessible names. | jsdom is not a real browser, which is why the feature tests exist. |
| **Cucumber (Gherkin) + Playwright** | Gherkin scenarios are readable acceptance criteria: they were written before the code and told the coding agent what "done" means. Playwright drives real Chromium against the production build. | Slower than unit tests, and step definitions are extra code. |
| **Docker Compose + GitHub Actions** | `docker compose up --build` runs everything with nothing but Docker installed. CI runs the same npm scripts as a developer. | The first Docker build takes several minutes. |

## Server

### Layers

The server separates HTTP, pure logic and persistence, so most rules can be
tested without a database or a network:

| Layer | Files | I/O |
|---|---|---|
| HTTP | `routes/*.ts`, `http/schemas.ts`, `http/errors.ts`, `http/openapi.ts` | request/response only |
| Pure logic | `junit/parse.ts`, `runs/prepare.ts`, `runs/summary.ts`, `tests/stats.ts` | none |
| Persistence | `runs/repository.ts` (writes), `runs/read.ts`, `tests/history.ts` (queries) | database |

`buildApp({ db })` builds the whole app without listening and takes the database
client as an argument. The server entry point, the Vitest route tests and the
Cucumber environment all use it, so the tests exercise the real wiring.

### Upload flow (`POST /api/runs`)

1. The route streams the multipart body and collects each `files` part as bytes
   (`@fastify/multipart` enforces the 10 MB per file and 20 file limits).
2. `prepareRun()` (pure) handles each file in upload order. It decodes the bytes
   as strict UTF-8, parses them with `parseJUnit()`, computes `sha256` and size,
   and shortens the file name to its last path segment. Then it adds up the
   totals across files. The first bad file throws an `AppError` whose message
   starts with that file's name, so **nothing is written** for a rejected upload.
3. `saveRun()` writes the run, its raw reports, suites and test cases in **one
   transaction**.
4. The route returns `201` with a `RunSummary` and a `Location` header.

Validating everything before opening the transaction keeps the rejection path
simple and cheap: no rollback is needed for bad input.

### JUnit parsing

`parseJUnit(xml: string): ParsedReport` is a pure function on top of
`fast-xml-parser`. JUnit XML has no single standard, so the parser picks one
documented behaviour for each variation (spec section 2):

- Either root is accepted: `<testsuites>` or a single `<testsuite>`.
- Nested suites are flattened to `Outer / Inner`. Pure wrapper suites disappear,
  so every stored suite contains its own test cases.
- **Counts are recomputed from the test cases.** The `tests`/`failures`
  attributes in real reports are often missing or wrong, and recomputing keeps
  run, suite and test case totals consistent with each other.
- A parent suite's duration is the sum of its children, because its own `time`
  already includes them and adding both would count them twice.
- DOCTYPE entities that refer to other entities are not expanded, which defuses
  "billion laughs" documents. A unit test covers this.

### Data model

Prisma on SQLite, with four tables: `Run` → `RawReport` → `Suite` → `TestCase`
(full schema in spec section 3, source of truth in
`packages/server/prisma/schema.prisma`). The key choices:

- **One upload is one immutable run.** There are no update or delete endpoints.
  Every relation uses `onDelete: Restrict`, so the database itself refuses to
  delete a run that has results. Migrations must never rewrite stored history.
- **The original XML is stored byte-for-byte** in `RawReport` (with the BOM, if
  any), together with its `sha256`. Nothing the parser ignores is lost
  (`<system-out>`, `<properties>`), a future parser change can re-read old
  uploads, and the download endpoint returns exactly the uploaded bytes.
  Raw XML lives in its own table so run lists never load it.
- **Totals are stored on `Run` and `Suite`** when the upload is written. Runs
  never change, so the totals never go stale, and the run list needs no
  aggregate query.
- **`TestCase.runId` is denormalized** (it is also reachable through `Suite`), so
  the per-run test query filters on an indexed column without a join.
- **Test identity is `testKey = classname + "::" + name`.** It is the only
  identity a JUnit file gives a test across runs. Renaming a test or moving it
  to another class therefore starts a new history; that is the expected JUnit
  behaviour, not a bug.

### Queries

**Duplicate files** are found when a run's detail is read, not when it is
uploaded. Re-uploading is allowed (it is still a new run), so nothing needs to
be stored: for each file, one indexed lookup on `RawReport.sha256` finds the
earliest earlier run with the same bytes. A run has at most 20 files, so this
adds at most 20 small queries to the run detail, and none to the run list.

Most reads use Prisma's query API. The test explorer query
(`GET /api/runs/:runId/tests`) uses raw SQL, because it sorts by status severity
(error, failed, skipped, passed), an order Prisma can't express. It is written
with `Prisma.sql` tagged templates, so every value is a bound parameter, and the
`q` search escapes `%` and `_` so they match literally.

Test history statistics (pass rate, runs seen, last failure, flaky) are
computed in `tests/stats.ts`, a pure function over the history entries, rather
than in SQL. One test's history is small, and the rules are easier to read and
unit-test in TypeScript.

**Flaky** means that within the most recent 10 non-skipped results, the outcome
switched between passing and failing at least twice. One switch is a regression
or a fix. Two or more switches in a short window is the usual sign of a flaky test.

### API contract

- Every route declares JSON schemas for params, query, body and responses
  (`http/schemas.ts`). Fastify validates requests and serializes responses with
  them, and `@fastify/swagger` turns the same schemas into the OpenAPI 3.1
  document at `/api/openapi.json`. Validation and documentation can't drift
  apart, and `openapi.test.ts` checks that every route is listed.
  `@fastify/swagger-ui` serves that document as an interactive page at
  `/api/docs`, so the API can be explored and tried without other tools.
- Every error has one shape, `{ "error": { "code", "message" } }`, produced by
  throwing `AppError(statusCode, code, message)`. The client can branch on
  `code` and show `message` to the user.
- Durations are integer milliseconds. Timestamps are ISO-8601 UTC strings.

## Web

- **Routing:** React Router (v7), one page component per route
  (`src/App.tsx`, spec section 5).
- **Code splitting:** each page is lazy-loaded (`React.lazy`) into its own
  chunk, with a "Loading page…" fallback under the header. Recharts is most of
  the bundle's size and only the run history and test history pages use it, so
  the other pages no longer download it. The first download went from one
  722 kB file (213 kB gzipped) to a 265 kB entry chunk (85 kB gzipped) plus the
  page's own chunk.
- **URL state:** filters, search and paging live in the query string
  (`useSearchParams`). Reloading a page or sharing a link keeps the exact view,
  and the browser's back button undoes a filter change.
- **Data loading:** `src/api/client.ts` is the only module that calls `fetch`.
  It is typed with `@trd/shared` and turns error responses into
  `ApiRequestError`. Pages load data through `useAsync`, which aborts stale
  requests and keeps the previous data on screen, dimmed, while the next page or
  filter loads, so the layout doesn't jump.
- **Accessibility:** semantic HTML (tables with row headers, labelled regions,
  real buttons and links), a skip link, and breadcrumbs. A status is never shown
  by colour alone: `StatusBadge` always pairs an icon with a text label. The
  feature tests find UI by role and accessible name, so they also check that
  these names exist.
- **Charts** (Recharts) follow fixed rules: a legend for two or more series, a
  tooltip on every chart, and a table view for every chart. The status colours
  were checked with a palette validator for colour-blind separation and contrast
  in light and dark mode (spec section 5). Two chart choices changed after
  seeing real data:
  - **The run history chart shows failing tests only.** A first version stacked
    all four statuses, and passed counts were so much larger that failures
    showed up as 2px slivers.
  - **The run detail page uses a segmented bar of counts** instead of a donut,
    because a donut makes close values hard to compare.

## Deployment

`docker compose up --build` runs the full app at <http://localhost:8080>.
One multi-stage `Dockerfile` builds two images:

| Service | Image | Role |
|---|---|---|
| `api` | Node 22 slim, production dependencies only | Runs `prisma migrate deploy` on start, then the Fastify server on port 3000. A health check polls `/api/health`. The SQLite file lives in the `trd-data` volume, so runs survive restarts and rebuilds. |
| `web` | nginx | Serves the built SPA. Forwards `/api/` to the `api` service and serves `index.html` for any other path (so `/runs/<id>` opens directly). Assets in `/assets` have content-hashed names and are cached for a year. |

`web` waits for `api` to report healthy. Only the `web` port is published, so
the browser sees one origin and needs no CORS setup. Because migrations run on
container start, the `prisma` CLI is a runtime dependency of the server package.

## Known limitations and next steps

- **Large uploads are slow to store.** A file with 10,000 test cases takes about
  0.3 s to parse and 3.5 s to write through Prisma's `createMany` on SQLite.
  Batching the test case inserts with raw SQL would fix this if large reports
  become common.
- **Single SQLite file.** That's fine for a single-user tool. SQLite allows one
  writer at a time, so many concurrent uploads, or more than one API instance,
  would need a server database (Prisma makes moving to Postgres a small change).
- **Flakiness uses a fixed rule** (10 results, 2 switches). It could be made
  configurable, or extended to retries within one run.
- **No authentication** and no artifacts such as screenshots or logs: both are
  out of scope by requirement.

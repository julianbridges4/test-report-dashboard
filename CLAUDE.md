# CLAUDE.md

Context for AI agents (and humans) working in this repo.

## Project

A test reporting dashboard: users upload JUnit XML files, every upload is stored
as an immutable run, results are explored through a visual React frontend, and the
same data is exposed through a documented REST API. This is an interview homework,
so clarity, tests and documentation matter as much as features.

**Source of truth:** [`docs/ai/spec.md`](docs/ai/spec.md) (requirements, data model,
API, UI routes). Acceptance criteria live in [`features/`](features/) as Gherkin.
If code and spec disagree, stop and ask; do not silently change either.

Required repo deliverables: `README.md`, `DESIGN.md`, `TESTING.md`, this file,
`docs/ai/*` and `features/*.feature`.

Out of scope: authentication, live streaming of results, screenshots / logs /
other artifacts.

## Stack

| Area | Choice |
|---|---|
| Runtime | Node 22, TypeScript (strict, ESM) |
| Monorepo | npm workspaces: `packages/shared`, `packages/server`, `packages/web` |
| Backend | Fastify, `@fastify/multipart` (uploads), `@fastify/swagger` (OpenAPI), `@fastify/swagger-ui` (API docs page) |
| XML parsing | `fast-xml-parser` |
| Persistence | Prisma + SQLite |
| Frontend | React + Vite, React Router, Recharts |
| Unit/component tests | Vitest, React Testing Library |
| Feature tests | Cucumber.js (Gherkin) + Playwright |
| Delivery | Docker Compose, GitHub Actions CI |

Don't add dependencies outside this list without asking first. Dev tooling
that supports the stack is fine: `tsx` (server dev), ESLint + `typescript-eslint`,
`@vitejs/plugin-react`, `jsdom`, `@types/*`, `better-sqlite3` (the driver behind
Prisma's SQLite adapter, used directly only by the test DB helper).

## Folder layout

> Workspaces are scaffolded (packages `@trd/shared`, `@trd/server`, `@trd/web`).

```
packages/
  shared/            API DTO types, TestStatus union, testKey helper (no runtime deps)
  server/
    src/app.ts       buildApp() factory (used by server entry AND tests)
    src/routes/      HTTP only: one plugin per resource (runs, tests, health)
    src/runs/        run logic: prepare.ts (pure: validate+parse+combine files),
                     repository.ts (writes), read.ts (queries), summary.ts (DTO mapping)
    src/tests/       test history: history.ts (query), stats.ts (pure: pass rate, flaky)
    src/http/        error handler, JSON schemas, OpenAPI (/api/openapi.json, Swagger UI at /api/docs), limits
    src/errors.ts    AppError(statusCode, code, message): throw it for API errors
    src/junit/       pure JUnit parser: string -> ParsedReport (no DB/HTTP)
    src/db/          createDb() Prisma client factory + repository functions
    src/generated/   generated Prisma client (gitignored, never edit)
    src/test/        test helpers: createTestDb(), createTestApp()
    prisma/          schema.prisma, migrations/ (committed)
    prisma7.config.ts  Prisma CLI config (schema path, DATABASE_URL)
  web/
    src/App.tsx      route table (spec section 5); main.tsx wraps it in BrowserRouter
    src/pages/       one component per route, each with a *.test.tsx
    src/components/  reusable UI pieces (charts, tiles, status badge/strip, pagination)
    src/api/         typed fetch client using @trd/shared types (the only place that calls fetch)
    src/lib/         format.ts (durations, percents, run titles), useAsync.ts (loading hook)
    src/test/        await renderApp(url) with MemoryRouter, fixtures, typed API mocks
    src/styles.css   design tokens (light + dark) and all styles
features/
  *.feature          Gherkin acceptance specs (@ui / @api)
  step_definitions/  Cucumber steps (TypeScript), one file per area (upload, runs, failures, history, api)
  support/           env.ts (starts API + built web app + Chromium once), world.ts (per-scenario state),
                     hooks.ts (empty DB per scenario, browser per @ui scenario), ui.ts (role-based locators)
  fixtures/          sample JUnit XML files used by scenarios (listed in spec section 7)
cucumber.mjs         Cucumber config (support code, report to reports/cucumber-report.html)
docs/ai/             spec.md (source of truth) and README.md (how the app was built with AI)
docs/screenshots/    PNGs used by README.md (captured from the app with sample runs)
.github/workflows/   ci.yml: three parallel jobs on push to main and on PRs: checks (db:check,
                     typecheck, lint, npm test, build), features (test:features; report uploaded)
                     and docker (docker:smoke)
scripts/             dev.mjs (runs server + web), docker-smoke.mjs (builds and checks the Compose stack)
docker-compose.yml   two services: api (Fastify + SQLite in the trd-data volume) and web (nginx, port 8080)
Dockerfile           multi-stage; targets "api" and "web" (docker/nginx.conf: SPA fallback + /api proxy)
```

## Commands


```sh
npm install                 # install all workspaces (also generates the Prisma client)
npm run db:migrate -- --name <change>   # after editing schema.prisma: new migration + apply
npm run db:check            # fails if migrations and schema.prisma have drifted
npm run dev                 # applies pending migrations, then server (:3000) + web (:5173, proxies /api)
npm run build               # build shared, server, web
npm run typecheck           # tsc --noEmit in every workspace
npm run lint                # eslint
npm test                    # Vitest unit + component tests, all workspaces
npm run test:features       # Cucumber + Playwright; builds the web app, starts it and the API on a temp DB
docker compose up --build   # full app at http://localhost:8080 (API at /api; WEB_PORT=... to change)
docker compose down -v      # stop and delete the stored runs (the trd-data volume)
npm run docker:smoke        # build the images, start them as project "trd-smoke" on :8089, check, tear down
```

Run a single workspace: `npm test -w packages/server`.
CI (`.github/workflows/ci.yml`) runs these same scripts, so a change that passes
them locally should pass CI. Add a new check as an npm script first, then call it
from the workflow.
Run one feature: `npm run test:features -- features/upload_results.feature`
(or one scenario: `features/upload_results.feature:11`). The feature tests need
Playwright's Chromium once per machine: `npx playwright install chromium`.
A failed `@ui` scenario attaches a screenshot to `reports/cucumber-report.html`.

## Conventions

### Working style
- **Small commits**, one concern each, Conventional Commits style
  (`feat(server): parse nested testsuites`, `test(web): ...`, `docs: ...`).
- **Tests with every feature.** Logic gets a Vitest unit test; anything
  user-visible also gets (or updates) a Gherkin scenario.
- **Never skip, delete or weaken tests to make things pass.** No `.skip`,
  `.only`, `@ignore`/`@wip` tags left behind, loosened assertions or deleted
  scenarios. Fix the code, or stop and explain why the test is wrong.
- Keep `docs/ai/spec.md`, `DESIGN.md` and `TESTING.md` in step with behaviour:
  update them in the same commit as the change.
- Dev machine is Windows: npm scripts must be cross-platform (no bash-only
  syntax, no `rm -rf`; use Node scripts or cross-platform tools).

### Code
- Unit and component tests sit next to the code as `*.test.ts(x)`.
- `@trd/shared` is consumed from source in dev, typecheck and tests (its
  `"source"` export condition, plus a Vite alias), so it needs no build step there.
  Production builds use its compiled `dist/`. The root `build` script builds
  shared first.
- Server imports use `.js` extensions (NodeNext ESM). Web uses Bundler
  resolution, so it does not.
- Shared request/response types live in `packages/shared`; server and web both
  import them. Never duplicate an API type in the web package.
- The JUnit parser is a pure function with no I/O, so it is unit-tested in
  isolation against fixture strings.
- Every Fastify route declares JSON schemas for params, query, body and
  responses (in `src/http/schemas.ts`); they also generate the OpenAPI document.
  A new route must show up in `src/http/openapi.test.ts`.
- Raw SQL is fine when Prisma can't express a query (e.g. custom sort order), but
  only through `Prisma.sql` tagged templates, so every value is a bound parameter.
  Never build SQL by string concatenation.
- Errors use one shape: `{ "error": { "code": string, "message": string } }`.
- Durations are integer milliseconds. Timestamps are ISO-8601 UTC strings.
- Runs are append-only: no update or delete endpoints, no destructive migrations
  of stored history.
- Test identity is `testKey = classname + "::" + name` (helper in `shared`).
- Server tests use `buildApp()` + `app.inject()` and `createTestDb()`
  (`src/test/db.ts`), which applies the committed migrations to a temp SQLite
  file. Never touch the dev database (`packages/server/dev.db`).

### Database (Prisma 7)
- Prisma 7 runs through a driver adapter: always create clients with
  `createDb()` (`src/db/client.ts`, which uses `@prisma/adapter-better-sqlite3`),
  never with `new PrismaClient()` elsewhere.
- Import model types from `../generated/prisma/client.js`, not `@prisma/client`.
- `prisma` (the CLI) is a runtime dependency of the server, not a dev one: the
  api container runs `prisma migrate deploy` on start.
- Pin `prisma`, `@prisma/client` and the adapter to the same 7.x version. npm's
  `latest` tag for `prisma` currently points at an 8.0 release candidate, so
  don't `npm i prisma@latest`.
- Schema changes always come with a migration (`npm run db:migrate -- --name ...`)
  in the same commit. Never edit an applied migration; add a new one.
- `DATABASE_URL` defaults to `file:./dev.db`, relative to `packages/server`.
  Containers and CI set it explicitly.
- Don't run `prisma init` in the repo: it also writes AI skill folders
  (`.claude/`, `.agents/`, `.windsurf/`).
- Frontend: semantic HTML and accessible names (Playwright and RTL select by
  role/label, not CSS classes). Use `data-testid` only as a last resort.
- Feature steps: one Gherkin phrase, one step definition; reuse an existing
  phrase before adding a new one (`npm run test:features -- --dry-run` lists
  undefined or ambiguous steps). Steps find UI by role, label or accessible name
  (helpers in `features/support/ui.ts`) and read text without `aria-hidden`
  icons. Given steps seed data through the API, not the browser. Wait with
  Playwright's auto-retrying `expect`, never with fixed sleeps.
- Pages are lazy-loaded (`React.lazy` in `App.tsx`, one chunk each, so the
  chart library loads only with the pages that use it). A new page is added the
  same way and to the preload list in `src/test/render.tsx`.
- Page tests render the whole app with `await renderApp(url)` (it resolves once
  the lazy page is shown) and mock the API module
  with `vi.mock('../api/client', ...)`, keeping the real `ApiRequestError`.
  Never mock `fetch` in page tests; `api/client.test.ts` covers the client.
- Filter, search and paging state belongs in the URL (`useSearchParams`).
- Status is never shown by colour alone: use `StatusBadge` (icon + label).
  Status colours and chart rules are in spec section 5. Change colours only
  after re-running the dataviz palette validator.
- Charts (Recharts) must keep a table view and a legend for two or more series.
  Recharts ignores most `className` props, so style it through its own
  `.recharts-*` classes in `styles.css`.
- React Router is pinned to v7: v8 needs Node ≥ 22.22.

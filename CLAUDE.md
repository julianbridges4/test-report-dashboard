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
| Backend | Fastify, `@fastify/multipart` (uploads), `@fastify/swagger` (OpenAPI) |
| XML parsing | `fast-xml-parser` |
| Persistence | Prisma + SQLite |
| Frontend | React + Vite, React Router, Recharts |
| Unit/component tests | Vitest, React Testing Library |
| Feature tests | Cucumber.js (Gherkin) + Playwright |
| Delivery | Docker Compose, GitHub Actions CI |

Don't add dependencies outside this list without asking first.

## Folder layout

> Planned. Only `CLAUDE.md`, `docs/ai/` and `features/*.feature` exist so far.

```
packages/
  shared/            API DTO types, TestStatus union, testKey helper (no runtime deps)
  server/
    src/app.ts       buildApp() factory (used by server entry AND tests)
    src/routes/      one file per resource (runs, tests, health)
    src/junit/       pure JUnit parser: string -> ParsedReport (no DB/HTTP)
    src/db/          Prisma client + repository functions
    prisma/          schema.prisma, migrations/
  web/
    src/pages/       one component per route (see spec "UI routes")
    src/components/  reusable UI pieces (charts, tables, status badges)
    src/api/         typed fetch client using @shared types
features/
  *.feature          Gherkin acceptance specs (@ui / @api)
  step_definitions/  Cucumber steps (TypeScript)
  support/           World, hooks (start app on a temp SQLite DB, Playwright browser)
  fixtures/          sample JUnit XML files used by scenarios
docs/ai/             spec.md and other AI context
.github/workflows/   ci.yml
docker-compose.yml
```

## Commands

> Intended root scripts. They become real when the workspaces are scaffolded.

```sh
npm install                 # install all workspaces
npm run db:migrate          # prisma migrate dev (server workspace)
npm run dev                 # server (:3000) + web (:5173, proxies /api)
npm run build               # build shared, server, web
npm run typecheck           # tsc --noEmit in every workspace
npm run lint                # eslint
npm test                    # Vitest unit + component tests, all workspaces
npm run test:features       # Cucumber + Playwright; starts the app on a temp DB
docker compose up --build   # full app at http://localhost:8080
```

Run a single workspace: `npm test -w packages/server`.
Run one feature: `npm run test:features -- features/upload_results.feature`.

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
- Shared request/response types live in `packages/shared`; server and web both
  import them. Never duplicate an API type in the web package.
- The JUnit parser is a pure function with no I/O, so it is unit-tested in
  isolation against fixture strings.
- Every Fastify route declares JSON schemas for params, query, body and
  responses; they also generate the OpenAPI document.
- Errors use one shape: `{ "error": { "code": string, "message": string } }`.
- Durations are integer milliseconds. Timestamps are ISO-8601 UTC strings.
- Runs are append-only: no update or delete endpoints, no destructive migrations
  of stored history.
- Test identity is `testKey = classname + "::" + name` (helper in `shared`).
- Server tests use `buildApp()` + `app.inject()` against a fresh SQLite file
  per test file; never touch the dev database.
- Frontend: semantic HTML and accessible names (Playwright and RTL select by
  role/label, not CSS classes). Use `data-testid` only as a last resort.

# Test Report Dashboard: Specification

Status: v1, implemented. This is the source of truth for agents
working in this repo; see [`CLAUDE.md`](../../CLAUDE.md) for stack and
conventions. Acceptance criteria are in [`features/`](../../features/).

## 1. Requirements

| ID | Requirement |
|---|---|
| R1 | Users can upload one or more JUnit XML files; each upload creates a run. |
| R2 | Results are shown in a visual, navigable, intuitive web frontend. |
| R3 | A backend REST API gives access to all result data. |
| R4 | The full history of every upload is stored, including the original raw XML. |
| R5 | Users can follow a single test across runs (history, pass rate, flakiness). |
| R6 | The project has unit-level (Vitest) and feature-level (Cucumber + Playwright) automated tests. |

### Out of scope
- Authentication and authorization (single anonymous user).
- Live streaming of results while a test run is in progress.
- Screenshots, logs and other artifacts. `<system-out>` / `<system-err>` and
  `<properties>` are **not** extracted into fields; they remain available in the
  stored raw XML.
- Editing or deleting runs (history is append-only).

## 2. JUnit XML input rules

The parser (`packages/server/src/junit/`) is a pure function:
`parseJUnit(xml: string): ParsedReport`. It parses one file and throws
`JUnitParseError` with `code` `MALFORMED_XML` or `NOT_JUNIT`. Its `message`
leaves out the file name (`not well-formed XML: ... (line N)`,
`not a JUnit report: root element is <x>, ...`), so the upload route can add it
(`results.xml is not well-formed XML: ...`). One message is rewritten: when a
file ends with several tags still open, fast-xml-parser prints its internal tag
list and always says line 1, so the parser says
`Unclosed tags 'testsuites', 'testsuite', 'testcase': the file ends before they are closed.`
with no line number. One unclosed tag keeps the library's message and the line
the tag opens on (`Unclosed tag 'testsuite'. (line 4)`).

- **Root element:** exactly one root, either `<testsuites>` (with 0..n
  `<testsuite>` children) or a single `<testsuite>`. Any other root gives
  `NOT_JUNIT`. No root, several roots, or text outside the root gives
  `MALFORMED_XML`.
- **Nested suites:** `<testsuite>` inside `<testsuite>` is flattened depth-first,
  and the inner suite's name becomes `Outer / Inner`. A suite is kept if it has
  its own test cases or no child suites. Pure wrapper suites (child suites only)
  disappear.
- **Names:** a blank suite name becomes `(unnamed suite)` and a blank test name
  becomes `(unnamed test)`. A missing or blank `classname` falls back to the
  enclosing (flattened) suite name.
- **Status** (first match wins):
  1. `<error>` child: `error`
  2. `<failure>` child: `failed`
  3. `<skipped>` child: `skipped`
  4. otherwise: `passed`
- **Failure details:** from the first `<error>` (or else `<failure>`) element we
  take the `message` attr → `failureMessage`, the `type` attr → `failureType`,
  and the text content including CDATA (the stack trace) → `failureDetails`.
  Values are trimmed, and blank values become `null`. `<skipped message>` is
  not stored.
- **Time:** the `time` attribute is in seconds (decimal). It is converted to
  integer ms with `Math.round(s * 1000)`. A missing, invalid or negative value
  gives 0 for a test case.
  - **Suite duration:** a leaf suite uses its own `time` if it is valid. A suite
    with child suites, or a leaf with no valid `time`, uses the sum of its own
    test cases, because a parent's `time` already includes its children.
  - **Report duration:** the sum of the suite durations.
- **Counts** (tests/passed/failed/errors/skipped) are **recomputed from test
  cases**. Count attributes in the XML are ignored.
- **Suite timestamp:** the `timestamp` attr must be ISO-8601 (`YYYY-MM-DDThh:mm...`).
  A value without a zone is read as UTC. Anything else gives `null`. The report's
  `sourceTimestamp` is the earliest suite timestamp.
- **Hostname:** the suite's `hostname` attr, or `null`.
- **Encoding:** the parser takes a string. The upload route decodes bytes as
  UTF-8. A leading BOM is tolerated.
- **Entities:** the standard XML entities are decoded. DOCTYPE entities that
  refer to other entities are left unexpanded, which defuses "billion laughs"
  documents (this is fast-xml-parser's own behaviour and is covered by a test).
- A report with zero test cases is valid (it produces a run with 0 tests).

### Upload validation

| Condition | HTTP | `error.code` |
|---|---|---|
| No file in request | 400 | `NO_FILES` |
| File is not well-formed XML, is empty, or is not valid UTF-8 | 400 | `MALFORMED_XML` |
| Well-formed XML but not JUnit | 422 | `NOT_JUNIT` |
| A single file > 10 MB | 413 | `FILE_TOO_LARGE` |
| More than 20 files in one request | 400 | `TOO_MANY_FILES` |
| `label` over 200 characters, or a file sent in a field other than `files` | 400 | `VALIDATION_ERROR` |
| Request body is not `multipart/form-data` | 415 | `UNSUPPORTED_MEDIA_TYPE` |

If any file in a multi-file upload is invalid, the **whole upload is rejected**
and nothing is stored. Files are checked in upload order, and the error for the
first bad file is returned. Its message starts with that file's name, for example
`broken.xml is not well-formed XML: Unclosed tag 'testsuite'. (line 1)`.

Accepted uploads are handled like this:
- The bytes are decoded as strict UTF-8, keeping any BOM, so the stored `xml`
  re-encodes to exactly the uploaded bytes.
- `sha256` and `sizeBytes` are computed from the raw bytes.
- Client file names are reduced to their last path segment (`C:\ci\out.xml`
  becomes `out.xml`).
- A missing content type is stored as `application/octet-stream`.
- The run, its reports, suites and test cases are written in one transaction.

Re-uploading identical content is allowed and creates a new run. Each raw
report stores a `sha256`, and the run detail flags a file whose bytes an
earlier run already holds (see `GET /api/runs/:runId`).

**Known limitation:** storing is the slow part of an upload. A file with 10,000
test cases takes about 0.3 s to parse and 3.5 s to write through Prisma's
`createMany` on SQLite. If large reports become common, the fix is to batch the
test case inserts with raw SQL.

## 3. Data model (Prisma + SQLite)

The real schema is `packages/server/prisma/schema.prisma`, and its migrations are
in `packages/server/prisma/migrations/`. The block below summarizes it. If the two
differ, the schema file wins and this section must be updated.

`TestStatus` is stored as a `String` column. It is typed in TypeScript as
`'passed' | 'failed' | 'error' | 'skipped'` (exported from `packages/shared`).
All relations use the default `onDelete: Restrict`, so a run that has stored
results cannot be deleted. This enforces append-only history in the database itself.

```prisma
model Run {
  id              String      @id @default(cuid())
  createdAt       DateTime    @default(now())   // upload time
  label           String?                       // optional user label, e.g. "nightly #42"
  sourceTimestamp DateTime?                     // earliest suite timestamp in the XML
  tests           Int
  passed          Int
  failed          Int
  errors          Int
  skipped         Int
  durationMs      Int                           // sum of suite durations
  reports         RawReport[]
  suites          Suite[]
  testCases       TestCase[]
  @@index([createdAt])
}

model RawReport {           // one per uploaded file; kept apart so run lists stay light
  id          String   @id @default(cuid())
  runId       String
  run         Run      @relation(fields: [runId], references: [id])
  filename    String
  contentType String
  sizeBytes   Int
  sha256      String
  xml         String              // full original document, byte-for-byte (UTF-8)
  suites      Suite[]
  @@index([runId])
  @@index([sha256])
}

model Suite {
  id         String     @id @default(cuid())
  runId      String
  run        Run        @relation(fields: [runId], references: [id])
  reportId   String                // which RawReport it came from
  report     RawReport  @relation(fields: [reportId], references: [id])
  name       String
  timestamp  DateTime?
  hostname   String?
  tests      Int
  passed     Int
  failed     Int
  errors     Int
  skipped    Int
  durationMs Int
  testCases  TestCase[]
  @@index([runId])
  @@index([reportId])
}

model TestCase {
  id             String  @id @default(cuid())
  runId          String                      // denormalized for per-run queries
  run            Run     @relation(fields: [runId], references: [id])
  suiteId        String
  suite          Suite   @relation(fields: [suiteId], references: [id])
  name           String
  classname      String
  testKey        String                      // `${classname}::${name}`
  status         String                      // TestStatus
  durationMs     Int
  failureMessage String?
  failureType    String?
  failureDetails String?
  @@index([runId, status])
  @@index([testKey])
  @@index([suiteId])
}
```

The upload is written in **one transaction** (run, reports, suites, test cases).

## 4. API

Base path `/api`. JSON in and out unless noted. Errors:
`{ "error": { "code": string, "message": string } }`.
Unknown IDs return `404 { code: "NOT_FOUND" }`. Invalid query params return
`400 { code: "VALIDATION_ERROR" }`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/runs` | Upload 1..n JUnit files as one run |
| GET | `/api/runs` | Run history (paginated, newest first) |
| GET | `/api/runs/:runId` | Run detail with suite summaries |
| GET | `/api/runs/:runId/tests` | Test cases in a run (filterable, paginated) |
| GET | `/api/runs/:runId/raw` | Raw reports of a run |
| GET | `/api/tests/history` | One test's results across runs |
| GET | `/api/health` | Liveness |
| GET | `/api/openapi.json` | OpenAPI 3 document (generated by @fastify/swagger) |
| GET | `/api/docs` | Interactive API docs (Swagger UI, from @fastify/swagger-ui) |

### POST `/api/runs`
`multipart/form-data`: one or more parts named `files`, plus an optional text
field `label` (max 200 chars, trimmed; blank means no label). Other text fields
are ignored.
→ `201` with a `RunSummary` and a `Location: /api/runs/:id` header.

```ts
type Totals = { tests: number; passed: number; failed: number; errors: number; skipped: number };

type RunSummary = Totals & {
  id: string;
  createdAt: string;            // ISO
  label: string | null;
  sourceTimestamp: string | null;
  durationMs: number;
  passRate: number;             // passed / (tests - skipped), 0..1; 1 when denominator is 0
  reportCount: number;
};
```

All types below are exported from `packages/shared`. The Fastify JSON schemas
in `packages/server/src/http/schemas.ts` enforce them. Query parameters are
validated, and an out-of-range or unknown value returns `400 VALIDATION_ERROR`.

### GET `/api/runs?limit=20&offset=0`
`limit` 1..100 (default 20), `offset` ≥ 0.
→ `Page<RunSummary>` = `{ items, total, limit, offset }`, ordered by `createdAt`
desc (then `id` desc). The trend chart uses this endpoint.

### GET `/api/runs/:runId`
→ `RunDetail` = `RunSummary & { suites: SuiteSummary[], reports: RunReport[] }`.
`suites` are sorted by name, and `reports` are in upload order. An unknown run
returns 404.

```ts
type SuiteSummary = Totals & { id: string; name: string; timestamp: string | null; hostname: string | null; durationMs: number };
type RawReportMeta = { id: string; filename: string; sizeBytes: number; sha256: string };
type RunReport = RawReportMeta & { duplicateOf: DuplicateOf | null };
type DuplicateOf = { runId: string; runLabel: string | null; runCreatedAt: string; filename: string };
```

**Duplicate files:** `duplicateOf` is the earliest run *before* this one (in
run list order: `createdAt`, then `id`) that holds a file with the same
`sha256`, with that file's name there. It matches by content, so a renamed copy
is flagged too, and every re-upload of a file points at the original. Files of
the same run are not compared with each other, and a later upload never flags
an earlier run. `null` means no earlier run holds the file.

### GET `/api/runs/:runId/tests`
Query parameters:
- `status`: a comma list of TestStatus values, lowercase, e.g. `failed,error`.
  Anything else returns 400.
- `suiteId`: a suite of another run simply matches nothing.
- `q`: a case-insensitive (ASCII) substring of the name or classname. `%` and
  `_` are matched literally.
- `limit` 1..500 (default 100), and `offset`.

Order: status severity (error, failed, skipped, passed), then suite name, then
test name. An unknown run returns 404.
→ `Page<TestCaseDto>`

```ts
type TestCaseDto = {
  id: string; suiteId: string; suiteName: string;
  name: string; classname: string; testKey: string;
  status: TestStatus; durationMs: number;
  failureMessage: string | null; failureType: string | null; failureDetails: string | null;
};
```

### GET `/api/runs/:runId/raw`
- Without params: `{ items: RawReportMeta[] }`.
- `?reportId=…`: the original file as `application/xml; charset=utf-8`, with
  `Content-Disposition: attachment; filename="<ascii fallback>"; filename*=UTF-8''<encoded>`.
  The bytes are identical to the upload, including any BOM.
- An unknown run, an unknown report, or a report that belongs to another run
  returns 404.

### GET `/api/tests/history?testKey=…&limit=50`
`testKey` is required (`classname::name`). `limit` 1..500 (default 50) limits
`entries` only. `stats` always cover the whole history.
→
```ts
type TestHistory = {
  testKey: string; name: string; classname: string;   // name/classname from the newest entry
  entries: Array<{                      // newest first (by run createdAt)
    runId: string; runCreatedAt: string; runLabel: string | null;
    testCaseId: string; status: TestStatus; durationMs: number; failureMessage: string | null;
  }>;
  stats: {
    runsSeen: number;                   // distinct runs containing this test
    passRate: number | null;            // passed / non-skipped entries; null if it never ran
    lastFailure: { runId: string; at: string } | null;   // newest failed or error entry
    flaky: boolean;                     // see below
  };
};
```
**Flaky:** within the most recent 10 entries, the outcome switched between
passing (`passed`) and failing (`failed`/`error`) at least twice. `skipped`
entries are ignored.
Runs where the test is absent produce no entry. If a test appears twice in one
run (duplicate names), both entries are listed, but the run counts once in
`runsSeen`. An unknown `testKey` returns 404.

### GET `/api/health`
→ `{ status: "ok" }`

### GET `/api/openapi.json`
An OpenAPI 3.1 document generated by `@fastify/swagger` from the route schemas.
The multipart body of `POST /api/runs` is added for the docs only, because the
route reads it from the stream. The document doesn't list itself.

### GET `/api/docs`
An HTML page (Swagger UI, served by `@fastify/swagger-ui`) that shows the same
document (fetched from `/api/docs/json`) and can send requests to the API with
"Try it out". Its own routes (`/api/docs/*`) are not listed in the document.

## 5. UI routes

Implemented in `packages/web/src/pages/`. All filter and paging state lives in
the URL, so reloading a page or sharing its link keeps the view.

| Route | Page | Contents |
|---|---|---|
| `/` (`?page=`) | Run history | "Failing tests in the last N runs" chart (failed and errors stacked per run, last 30, oldest → newest; click a column to open its run). Table: run (label, or upload time), uploaded at, total/passed/failed/errors/skipped, pass rate, duration; 20 per page. Empty state "No runs yet" links to Upload. |
| `/upload` | Upload | Drop zone or file picker (multiple files), list of selected files with Remove, optional label (max 200), Upload button (disabled until a file is chosen). An error about one file is shown under that file; other errors are shown above the button. On success, navigates to `/runs/:id`. |
| `/runs/:runId` | Run detail | Stat tiles (total, passed, failed, errors, skipped, pass rate, duration), a segmented bar of the status counts, "Failures" (errors then failures, up to 50, each linked to its history) or "All tests passed", suites table (each suite opens the explorer filtered to it), raw report download links. A note under the title names each file that an earlier run already holds, with a link to that run ("mixed_results.xml was already uploaded in nightly #1."). Unknown run: "Run not found". |
| `/runs/:runId/tests` (`?status=&suite=&q=&page=`) | Test explorer | Status chips (toggle, with counts), suite select, debounced name search. Paginated table, 50 per page: status, name, suite, duration, "History" link. A test with failure details expands (button on its name) to show the message, type and stack trace. |
| `/tests/history?testKey=` | Test history | Name, classname, "Flaky" badge; tiles for pass rate, runs seen, last failure (link) and stability. A status strip has one linked cell per run, oldest → newest. Then a duration line chart and a table of every entry, newest first, linking back to each run. |

Global layout: top nav with "Runs" and "Upload", a skip link, and breadcrumbs on
detail pages. Responses keep the previous view, dimmed, while a page reloads.

### Visual design (charts and status colours)

Charts follow the dataviz skill's rules:
- Thin columns (≤ 24px) with a 4px rounded data-end, and a 2px surface gap
  between stacked parts.
- 2px lines with ringed dots.
- Hairline grid and axes.
- A legend whenever there are two or more series.
- A hover tooltip on every chart.
- A table view for every chart (the trend chart has "Show the chart as a
  table"; the history page's table lists every duration and status).

**The trend chart shows failing tests, not every status.** A first version
stacked all four statuses. In a real run, passed counts were so much larger that
failures showed up as 2px slivers. Totals and pass rate are now in the tooltip
and the table view.

**The run detail uses a segmented bar, not the donut first planned.** A donut is
a poor way to compare close values. The bar prints counts, not percentages,
because a share of all tests would clash with the pass rate, which leaves
skipped tests out.

**Status colours** were checked with the skill's palette validator over all
pairs, in light and dark mode. The usual green/red status pair failed
colour-blind separation (ΔE 4.0 for deuteranopia), so these steps are used:

| Status | Light | Dark | Icon |
|---|---|---|---|
| passed | `#008a17` | `#008a17` | ✓ |
| failed | `#ec4647` | `#eb6263` | ✕ |
| error | `#6a4ce2` | `#9887ef` | ! |
| skipped (neutral) | `#8a8a8a` | `#9c9c9c` | – |

Passed, failed and error pass every check in both modes: worst colour-blind
ΔE 8.3 in light and 8.2 in dark, and all three reach 3:1 contrast against the
surface. A status is still never shown by colour alone: every badge, chip,
strip cell and legend pairs it with an icon and a text label. Dark mode has its
own selected steps (`prefers-color-scheme`).

## 6. Acceptance mapping

| Req | Feature file(s) | Unit tests (Vitest) |
|---|---|---|
| R1 | `upload_results.feature`, `results_api.feature` | `junit/parse.test.ts`, `runs/prepare.test.ts`, `routes/runs.test.ts`; web `UploadPage.test.tsx` |
| R2 | `browse_run_history.feature`, `inspect_failures.feature`, `test_history.feature` | web `pages/*.test.tsx`, `App.test.tsx`, `components/components.test.tsx`, `lib/format.test.ts` |
| R3 | `results_api.feature` | `routes/runs.read.test.ts`, `routes/tests.test.ts`, `app.test.ts`, `http/openapi.test.ts`; web `api/client.test.ts` |
| R4 | `browse_run_history.feature`, `results_api.feature` (raw XML round-trip) | `db/schema.test.ts`, `routes/runs.test.ts` (byte-for-byte), `routes/runs.read.test.ts` (raw download) |
| R5 | `test_history.feature`, `results_api.feature` | `tests/stats.test.ts`, `routes/tests.test.ts`; web `TestHistoryPage.test.tsx` |
| R6 | all of `features/`, CI workflow | n/a |

Server paths are under `packages/server/src/`, web paths under `packages/web/src/`.
[`TESTING.md`](../../TESTING.md) describes what each test file covers.

## 7. Fixtures

`features/fixtures/` (the feature tests upload these; `nested_suites.xml` gives
the suite name `Outer / Inner`):
- `all_passing.xml`: 1 suite, 5 passed.
- `mixed_results.xml`: 2 suites (`CheckoutTests`, `LoginTests`), 10 tests: 6 passed, 2 failed, 1 error, 1 skipped.
  It includes these tests:
  - error: `CheckoutTests::charges saved card`
  - failed: `CheckoutTests::applies discount code`, with message `expected total 90 but was 100` and a stack that mentions `CheckoutTests.java`
  - failed: `LoginTests::rejects expired session`
  - skipped: `LoginTests::supports SSO`
  - The suites' classnames equal their suite names.
- `second_module.xml`: 1 suite (`SearchTests`), 3 tests: 2 passed, 1 failed.
- `nested_suites.xml`: `<testsuite>` nested 2 levels.
- `single_testsuite_root.xml`: root is `<testsuite>`.
- `malformed.xml`: truncated XML.
- `not_junit.xml`: well-formed XML with a different root (`<project>`).
- `not_xml.txt`: plain text.
- `flaky_run_{1..4}.xml`: suite `LoginTests` in all four files. `LoginTests::rejects expired session` goes passed, failed, passed, failed. `LoginTests::accepts valid credentials` always passes.

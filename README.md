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
under `/api`, and its OpenAPI document is at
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

## Develop locally

Needs Node 22.

```sh
npm install
npm run dev   # API on :3000, web app on http://localhost:5173
```

See [`CLAUDE.md`](CLAUDE.md) for the full list of commands.

## Documentation

- [`docs/ai/spec.md`](docs/ai/spec.md): requirements, JUnit parsing rules, data
  model, API and pages.
- [`DESIGN.md`](DESIGN.md): how it is built and why.
- [`TESTING.md`](TESTING.md): the unit, feature and Docker tests, and how to run them.
- [`features/`](features/): acceptance criteria in Gherkin.

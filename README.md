# test-report-dashboard
A reporting dashboard web app for receiving, storing, and displaying test results.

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

See [`CLAUDE.md`](CLAUDE.md) for the full list of commands, and
[`docs/ai/spec.md`](docs/ai/spec.md) for requirements and the API.

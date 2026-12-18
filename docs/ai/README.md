# Building with AI coding agents

This app was built with an AI coding agent, as the assignment asks. This folder
and a few files elsewhere hold the context the agent worked from. This page
lists them and explains how they were used.

## Tools

- **Agent:** [Claude Code](https://claude.com/claude-code), the command-line
  coding agent, on Windows.
- **Model:** Claude Opus 5.5. Every commit after the initial one carries a
  `Co-Authored-By: Claude Opus 5.5` trailer.
- **Skill:** the **dataviz** skill, a Claude Code skill with chart design rules
  and a colour palette validator. It shaped the charts (legends, tooltips, a
  table view for every chart) and checked the status colours for colour-blind
  separation and contrast in light and dark mode (spec section 5). It is part of
  the Claude Code environment, so it is not copied into this repo.

## Context files

| File | Role |
|---|---|
| [`CLAUDE.md`](../../CLAUDE.md) | The agent's standing instructions, loaded into every session: the stack (and "don't add dependencies without asking"), folder layout, commands, code and test conventions, and the Prisma 7 pitfalls found along the way. |
| [`spec.md`](spec.md) | The source of truth: requirements R1 to R6, JUnit parsing rules, upload validation, data model, every API endpoint and page, chart and colour decisions. `CLAUDE.md` tells the agent to stop and ask when code and spec disagree, rather than change either. |
| [`features/*.feature`](../../features/) | Acceptance criteria in Gherkin, drafted before any code. They define "done" in a form both people and the agent can read, and the feature tests run them against the real app. |
| [`TESTING.md`](../../TESTING.md), [`DESIGN.md`](../../DESIGN.md) | Kept in step with the code in the same commit, so a new session starts from an accurate description. |

## How the work was done

The git history shows the order:

1. `CLAUDE.md` first: stack, layout, conventions.
2. The spec: requirements, data model, API.
3. Gherkin features: the acceptance criteria.
4. Scaffolding, then the database schema and first migration.
5. The JUnit parser with unit tests, then the upload endpoint, then the read
   endpoints and OpenAPI document.
6. The web app with component tests, then the Cucumber + Playwright feature tests.
7. CI, Docker Compose, then the README, DESIGN.md and TESTING.md.
8. Review and polish: a walkthrough from a fresh clone, a Docker smoke test in
   CI, a clearer upload error message, lazy-loaded pages, screenshots, and
   flagging of duplicate uploads.

Each step was a small commit in Conventional Commits style, with its tests and
doc updates in the same commit.

## Guardrails for the agent

An agent is fast but can be confidently wrong, so the repo makes mistakes loud:

- **Tests can't be quietly weakened.** `CLAUDE.md` forbids skipping, deleting or
  loosening tests to make a build pass, and an ESLint rule fails the build on
  `.skip`, `.only` or `.todo`.
- **Strict TypeScript** across all packages, with request and response types
  defined once in `@trd/shared`.
- **Schema checks:** `npm run db:check` fails if the migrations and
  `schema.prisma` drift apart.
- **CI runs everything** on every push: typecheck, lint, unit tests, build, all
  feature scenarios, and a Docker smoke test.
- **The person decides** anything outward-facing or hard to undo: changes to
  the spec, new dependencies, pushes.

## What the person did

The agent wrote the code, tests and docs. The person directed the work and
approved each step that mattered: which of the agent's suggestions to take
(for example duplicate flagging and lazy loading), every change to the spec,
and every push. On request, the agent also reviewed its own work the way a
reviewer would: a walkthrough of a fresh clone in Docker found a confusing
upload error message, which was then fixed with a test.

# SqlFlow

SqlFlow is a SQL practice application. The current repository contains a Next.js product app and separate landing app, an Express API, a pg-boss worker, shared packages, PostgreSQL migrations, tests, load tools, and deployment scripts.

## Technical documentation

| Topic | Document |
|---|---|
| Components, execution flow, sandbox boundary, failure model | [Architecture](docs/architecture.md) |
| HTTP contracts, authentication, browser journey, hints | [API and client flows](docs/api.md) |
| Persistence, grading rules, maintenance, discrepancies | [Data and grading](docs/data-and-grading.md) |
| Configuration, health, metrics, deployment behavior | [Operations](docs/operations.md) |
| Scripted GCP and Vercel path | [Deployment runbook](deploy/README.md) |

These documents describe the current working tree. The application migrations in `apps/api/migrations` define the operational app schema. The Prisma schema supports client generation and does not currently include every column introduced by later migrations.

## Workspace

| Path | Responsibility |
|---|---|
| `apps/web` | Product routes, SQL editor, API client, auth and progress state. |
| `apps/landing` | Separate marketing site, optionally mounted at the web root by a rewrite. |
| `apps/api` | Express API (`src/index.ts`) and separate worker (`src/worker.ts`). |
| `packages/auth`, `packages/database`, `packages/types`, `packages/validation`, `packages/ui` | Shared auth, database access, DTOs, validation, and presentation. |
| `deploy` | Docker, GCP, and Vercel deployment artifacts and runbook. |
| `loadtest` | Node and k6 workload drivers. |

## Local development

The root `package.json` uses Bun workspaces and Turborepo. `docker-compose.yaml` defines separate app and sandbox PostgreSQL services, a migration tool profile, and API/worker images. Use the values and scripts in the checked-in Compose and package files for the environment you choose.

1. Install dependencies with `bun install`.
2. Start the two databases with `docker compose up -d app-db sandbox-db`.
3. Apply application migrations with `docker compose --profile tools run --rm migrate`.
4. Configure `apps/api/.env` from `apps/api/.env.example` and web variables from `apps/web/.env.example` for host-based development.
5. Run `bun run dev:all` for the API, worker, and Next.js dev tasks. `bun run dev` does not start the worker.
6. Run `bun run seed` from `apps/api` to load checked-in sample assignments when needed.

The API and worker need separate listening ports in local development. The worker uses `PORT` if present and otherwise `WORKER_METRICS_PORT` or 5001. SQL execution, sandbox setup, and grading require the worker. The API returns a job ID before work completes.

## Verification

The root scripts expose `lint`, `typecheck`, and `test` through Turborepo. API integration and security tests require separate migrated test databases configured by `TEST_DATABASE_URL` and `TEST_SANDBOX_ADMIN_DATABASE_URL`; see `apps/api/tests/setup.ts`. Web component and hook tests run through Vitest. The root `e2e` script currently points to `apps/e2e`, which is absent from the current working tree, so it is not a verified runnable task.

No production capacity or live deployment status is inferred from this repository. See [operations](docs/operations.md) for measured versus code-defined metrics and the limits of the health checks.

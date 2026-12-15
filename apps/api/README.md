# API and worker

`src/index.ts` starts the Express API. `src/worker.ts` is a separate process that consumes pg-boss jobs, provisions sandbox databases, executes student SQL, and grades submissions. Both use the application PostgreSQL database; only the worker uses `SANDBOX_ADMIN_DATABASE_URL` and `SANDBOX_ROLE_SECRET`. The API returns a job ID for sandbox operations and does not wait for the worker result.

Detailed behavior is documented by capability:

- [Architecture and sandbox boundary](../../docs/architecture.md)
- [HTTP routes, authentication, and browser flow](../../docs/api.md)
- [Persistence, grading, and maintenance](../../docs/data-and-grading.md)
- [Configuration, health, metrics, and startup](../../docs/operations.md)

## Running locally

From this package, `bun run dev` starts the API and `bun run worker` starts the worker. The worker is required for `/sandbox/init`, `/sandbox/reset`, `/sandbox/execute`, and `/sandbox/grade` jobs to finish. The root `bun run dev:all` runs both alongside the Next.js apps through Turborepo.

The root `docker-compose.yaml` provides separate app and sandbox PostgreSQL 17 services and a migration service under the `tools` profile. `bun run migrate up` applies `apps/api/migrations` to `POSTGRES_URL`; `bun run seed` upserts the checked-in assignments and visible sample cases from `data/assignments.json`. The Prisma schema generates the auth client and is not the operational migration source. See the [deployment runbook](../../deploy/README.md) for the scripted container and GCP paths.

`src/config/env.ts` validates required API and worker variables at startup. `apps/api/.env.example` lists local values and optional integrations. When both processes share one host, use different listening ports: API `PORT` defaults to 5000, and the worker uses `PORT` if present, then `WORKER_METRICS_PORT`, then 5001.

## Tests

`bun run test` runs Vitest. `tests/setup.ts` requires `TEST_DATABASE_URL` and `TEST_SANDBOX_ADMIN_DATABASE_URL` and redirects runtime database settings to them. Configure those URLs to isolated, migrated test databases. The suite includes unit, API integration, and sandbox security tests; it does not establish production capacity or deployment correctness. `bun run lint` and `bun run typecheck` run the package checks.

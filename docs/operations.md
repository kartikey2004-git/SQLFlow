# Configuration, deployment, and observability

This page documents behavior present in the repository. `deploy/README.md` contains the deployment procedure; scripts are the source of truth for commands and resource settings. The repository cannot establish which cloud resources currently exist. Architecture and API details are in [architecture](architecture.md) and [HTTP contracts](api.md).

## Startup configuration

`loadApiEnv` requires `POSTGRES_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CORS_ORIGIN`, and `CLEANUP_TOKEN`; production requires at least 32 characters for the auth secret and 24 for the cleanup token. API `PORT` defaults to 5000. `loadWorkerEnv` requires `POSTGRES_URL`, `SANDBOX_ADMIN_DATABASE_URL`, and `SANDBOX_ROLE_SECRET`, with a 24-character production minimum for the last; `WORKER_CONCURRENCY` defaults to 4. The worker uses `PORT` if present, then `WORKER_METRICS_PORT`, then 5001. Validation occurs in the entry points before the listeners start. [Sources: `apps/api/src/config/env.ts`, `apps/api/src/index.ts`, `apps/api/src/worker.ts`.]

| Setting | Used by | Implemented effect |
|---|---|---|
| `POSTGRES_URL` | API, worker, migration script | Raw `pg` pool and pg-boss on application PostgreSQL. |
| `DATABASE_URL` | API auth client | Prisma adapter connection. Worker schema does not require it, although the database package is imported. |
| `SANDBOX_ADMIN_DATABASE_URL`, `SANDBOX_ROLE_SECRET` | Worker | Sandbox administrator pool and derived role credentials. |
| `POSTGRES_POOL_MAX`, `PGBOSS_POOL_MAX`, `SANDBOX_ADMIN_POOL_MAX` | Corresponding pools | Defaults 5, 4, 4 per process. |
| `SANDBOX_SCRIPT_TIMEOUT_MS`, `SANDBOX_MAX_DB_BYTES` | Worker | Defaults 15,000 ms and 200 MiB; parsed with `Number` and not validated by env schema. |
| `PGBOSS_POLL_INTERVAL_SECONDS`, `WORKER_CONCURRENCY` | Worker | Defaults 2 seconds and 4 local sandbox jobs. |
| `CORS_ORIGIN`, `COOKIE_DOMAIN` | API/auth | Credentialed allowed origins and optional cross-subdomain auth cookie domain. |
| `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` | API/auth | Enable respective provider only when both values exist. |
| `GOOGLE_GENERATIVE_AI_API_KEY`, `HINT_MODEL`, `HINT_WEB_SEARCH` | API | Enable hints, choose model, and optionally invoke Google Search during hint generation. |
| `METRICS_TOKEN` | API | Protect `/metrics` when set; when absent in production, API returns 404. Worker metrics server has no equivalent token check. |
| `CLEANUP_TOKEN` | API | Required for cleanup endpoints regardless of Better Auth session. |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AUTH_URL` | Web build | Browser API and auth bases; production requires API URL. |
| `API_ORIGIN`, `LANDING_ORIGIN`, `REVALIDATE_SECRET` | Web server | API and landing rewrites, server-side API base, and authenticated cache invalidation. |

These values come from the named modules and package configuration, not from `.env.example` alone. A shared `PORT` in local API and worker environments makes both try the same port; the worker reports `EADDRINUSE`. Pool limits multiply by process count. [Sources: `packages/database/src/{index,prisma}.ts`, `apps/api/src/{queue/boss,services/sandbox/sandboxDb,services/sandbox/execution.service}.ts`, `apps/web/src/lib/config.ts`, `apps/web/next.config.ts`, `apps/web/src/app/revalidate/route.ts`.]

## Local build and database lifecycle

The root `package.json` defines Bun workspaces and Turborepo tasks. `bun run dev` starts dev tasks, while `bun run dev:all` also starts the worker task. `docker-compose.yaml` defines separate PostgreSQL 17 app and sandbox containers, an optional migration tool service, and API/worker containers. The migration command is `node-pg-migrate` against `POSTGRES_URL`; Prisma client generation is a build step, not a schema migration. The sandbox bootstrap SQL is applied separately in the GCP migration script. The assignment seed reads `apps/api/data/assignments.json` and requires the active-title unique index from migration `1700000000008_assignments_title_unique.cjs`. [Sources: `package.json`, `turbo.json`, `docker-compose.yaml`, `apps/api/package.json`, `apps/api/scripts/seedAssignments.ts`, `deploy/gcp/08-migrate.sh`.]

`apps/api/Dockerfile` and `Dockerfile.worker` build separate images from the same package. The shell scripts under `deploy/gcp` define networking, two Cloud SQL instances, secrets, IAM, image build/push, migrations, API service, worker pool, scheduler, and monitoring setup in numbered order. `00-env.sh` checks the selected gcloud project and each script exits after displaying its plan unless `CONFIRM=yes`. `deploy/vercel/deploy.sh` links a Vercel project, sets `NEXT_PUBLIC_API_URL`, adds a domain, and deploys preview or production. These scripts express a deployment path; they do not verify present cloud state. [Sources: `deploy/gcp/*.sh`, `deploy/vercel/deploy.sh`.]

## Health, metrics, and cleanup

API `/livez` is a process response. API `/health` probes the app database and checks that the sandbox queue exists; it does not query the worker or sandbox database. The worker `/health` and `/livez` only report whether its shutdown flag is set. API `/metrics` includes default process metrics, HTTP duration, sandbox execution duration, timeout count, and a queue depth gauge. Execution duration and timeout metrics are recorded in the worker's registry, whereas HTTP duration is recorded in the API's registry; scraping one endpoint does not combine both. Worker `/metrics` is served by its own HTTP listener with no application token check. [Sources: `apps/api/src/{app,worker}.ts`, `apps/api/src/utils/metrics.ts`, `apps/api/src/services/sandbox/execution.service.ts`.]

`deploy/gcp/11-scheduler.sh` configures a daily and a ten-minute call to `/cleanup/perform`, both with `daysToKeep:7`, a token header, and one scheduler retry. The endpoint runs application cleanup and enqueues sandbox cleanup, so a 200 response does not prove the sandbox maintenance job has completed. The token is included in the Scheduler job configuration. The app cleanup is not one atomic transaction across reconciliation, rollups, deletions, and enqueueing; a failure leaves prior steps applied. [Sources: `deploy/gcp/11-scheduler.sh`, `apps/api/src/controllers/cleanup.controller.ts`, `apps/api/src/services/cleanup/cleanup.service.ts`.]

## Testing and known operational limits

API Vitest setup requires `TEST_DATABASE_URL` and `TEST_SANDBOX_ADMIN_DATABASE_URL` and redirects the runtime database variables to them. API integration tests exercise auth, assignments, progress, hints, sandbox, rate limiting, idempotency, and cleanup; security tests exercise sandbox isolation. Web Vitest tests cover proxy behavior, hooks, and selected presentation components. Test presence establishes intended coverage, not universal correctness; the live environment still needs migrations and appropriately privileged database connections. [Sources: `apps/api/tests/setup.ts`, `apps/api/tests/{integration,security,unit}`, `apps/web/src/**/*.test.tsx`, `apps/web/src/proxy.test.ts`.]

No production throughput, availability, or capacity figure can be inferred from code. Queue latency depends on worker availability, polling, instance count, connection budgets, and SQL workload. The repository supplies `loadtest/run.mjs`, `loadtest/k6-sqlflow.js`, and a metrics report, but no measured capacity result is embedded in the implementation. Role resource settings and sandbox hardening have best-effort paths, and misconfigured instance privileges can weaken expected isolation. Log redaction covers selected cookie, authorization, and password fields; full SQL is intentionally persisted in domain tables and may contain sensitive input. [Sources: `apps/api/src/services/sandbox/sandbox.service.ts`, `apps/api/src/utils/logger.ts`, `apps/api/src/repositories/{queryExecution,submission,hintRequest}.repository.ts`, `loadtest/*`.]

# Deployment runbook defined by this repository

This runbook describes the checked-in deployment scripts. It does not assert a current cloud deployment, project, DNS record, or achieved capacity. Read [operations](../docs/operations.md) and [architecture](../docs/architecture.md) for runtime behavior and limits.

## Local container path

The root `docker-compose.yaml` defines `app-db` and `sandbox-db` PostgreSQL 17 containers, a `migrate` service under the `tools` profile, and separately built `api` and `worker` images. It exposes the databases on host ports 5432 and 5433, API on 5000, and worker health/metrics on 5001. The Compose environment has local default secrets and passwords; supply appropriate values for any environment outside local testing. The migration service runs `node-pg-migrate` against the app database. [Source: `docker-compose.yaml`.]

## GCP script sequence

Scripts in `deploy/gcp` source `00-env.sh`. Set `PROJECT_ID`, `REGION`, and `DOMAIN`; `preflight` requires the active gcloud project to match `PROJECT_ID`. Each script prints a plan and exits before changes unless `CONFIRM=yes`. `IMAGE_TAG` defaults to a Git short hash and should stay consistent across build and deploy steps. Review each script's plan before running it. The scripts express a deployment path and may require CLI flag updates as external tools change. [Source: `deploy/gcp/00-env.sh`.]

| Order | Script | Checked-in action |
|---|---|---|
| 1 | `01-apis.sh` | Enables required Google APIs. |
| 2 | `02-network.sh` | Creates VPC, subnet, and private service access. |
| 3 | `03-artifact-registry.sh` | Creates an image repository. |
| 4 | `04-cloudsql.sh` | Creates separate app and sandbox PostgreSQL instances. |
| 5 | `05-secrets.sh` | Creates credentials and connection URL secrets. |
| 6 | `06-iam.sh` | Creates service accounts and secret access bindings. |
| 7 | `07-build-push.sh` | Builds and pushes API and worker images. |
| 8 | `08-migrate.sh` | Creates app database, runs app migrations, applies sandbox bootstrap SQL, selected by `STEPS`. |
| 9 | `09-deploy-api.sh` | Deploys the API service. |
| 10 | `10-deploy-worker.sh` | Deploys the worker pool. |
| 11 | `11-scheduler.sh` | Configures daily and ten-minute cleanup calls. |
| 12 | `12-monitoring.sh` | Configures the scripted uptime and alerting resources. |

The image and migration steps assume access to the app database and sandbox instance over the configured network. App migrations are in `apps/api/migrations`; the sandbox bootstrap is `deploy/sql/sandbox-bootstrap.sql`. Migration `1700000000002_sandbox_runner_role.cjs` is currently a no-op. Prisma client generation does not migrate either database. [Sources: `deploy/gcp/08-migrate.sh`, `apps/api/migrations/1700000000002_sandbox_runner_role.cjs`, `apps/api/Dockerfile`.]

`11-scheduler.sh` sends `POST /cleanup/perform` with `daysToKeep:7` and the `x-cleanup-authorization` secret header. Daily and ten-minute jobs both target the same endpoint, and the endpoint queues sandbox maintenance after synchronous app cleanup. The scheduler job definition contains the token header. [Sources: `deploy/gcp/11-scheduler.sh`, `apps/api/src/controllers/cleanup.controller.ts`, `apps/api/src/services/cleanup/cleanup.service.ts`.]

## Web and landing

`deploy/vercel/deploy.sh` links the web Vercel project, writes `NEXT_PUBLIC_API_URL` for preview and production, attempts to add `app.<DOMAIN>`, and deploys preview unless `PROD=yes`. The script does not deploy `apps/landing`; that is a separate Next.js app. The web app uses `LANDING_ORIGIN` to rewrite its root and landing static assets to that app. `API_ORIGIN` enables same-origin `/auth/*` and `/api/*` rewrites. Environment variables used in a Next.js build need to be present at build time. [Sources: `deploy/vercel/deploy.sh`, `apps/web/next.config.ts`, `apps/landing/next.config.ts`, `apps/web/src/lib/config.ts`.]

## Verification and rollback boundaries

API `/livez` responds without checking dependencies. API `/health` probes the app database and queue; worker `/health` reports its own shutdown flag. Check both processes and exercise a sandbox job before treating SQL execution as available. The scripts contain no end-to-end rollback transaction across app schema, API revision, worker revision, and sandbox databases. Reverting an image does not reverse migrations or submitted student work. [Sources: `apps/api/src/{app,worker}.ts`, `apps/api/src/queue/boss.ts`, `deploy/gcp/*.sh`.]

The deployment scripts contain resource defaults in `00-env.sh`, but those values are configuration choices, not measured service limits. Use the included load drivers and metrics report to evaluate a specific deployed environment. [Sources: `deploy/gcp/00-env.sh`, `loadtest/*`, `apps/api/scripts/metrics/*`.]

# SqlFlow architecture

This document describes the current working tree. Repository paths and symbols identify the implementation; deployment state outside the repository is not asserted. See [API and client flows](api.md), [data and grading](data-and-grading.md), and [operations](operations.md).

## Runtime boundaries

```mermaid
flowchart LR
  Browser --> Web[Next.js product app]
  Browser --> Landing[Next.js landing app]
  Web --> API[Express API]
  API --> AppDB[(Application PostgreSQL)]
  API --> Queue[pg-boss in application PostgreSQL]
  Queue --> Worker[Worker process]
  Worker --> AppDB
  Worker --> Sandbox[(Sandbox PostgreSQL)]
  API --> AI[Google AI provider]
```

`apps/web` owns the authenticated learning interface. `apps/landing` is a separate marketing app; `apps/web/next.config.ts` rewrites `/` and `/landing-static/*` to it only when `LANDING_ORIGIN` is set. Otherwise `apps/web/src/app/page.tsx` redirects `/` to `/assignments`. The API entry point is `apps/api/src/index.ts`; the separate worker entry point is `apps/api/src/worker.ts`. The API process uses the application database for domain records, Better Auth, and pg-boss. The worker also connects to the sandbox instance through `SANDBOX_ADMIN_DATABASE_URL` and executes student SQL there. The API source has no sandbox administrator connection path. This is a code boundary, not proof of network isolation in every deployment. [Sources: `apps/api/src/app.ts`, `apps/api/src/worker.ts`, `packages/database/src/index.ts`, `apps/api/src/services/sandbox/sandboxDb.ts`.]

The shared packages have narrower roles: `packages/types` declares client DTOs; `packages/validation` validates selected request bodies; `packages/auth` configures Better Auth; `packages/database` exports a raw `pg` pool and a Prisma client; `packages/ui` supplies presentation components. Repositories use the raw pool for domain queries. Better Auth uses Prisma. The Prisma schema is used for client generation; `apps/api/migrations` defines application database changes via `node-pg-migrate`. [Sources: `packages/*/src`, `apps/api/src/repositories`, `apps/api/package.json`, `apps/api/Dockerfile`.]

## Request and job lifecycle

```mermaid
sequenceDiagram
  participant C as Browser
  participant A as API
  participant Q as pg-boss
  participant W as Worker
  participant D as App DB
  participant S as Sandbox DB
  C->>A: POST /sandbox/execute or /grade
  A->>A: session, rate limit, body validation
  A->>Q: send sandbox_jobs, singletonKey user ID
  A-->>C: 202 with jobId
  C->>A: GET job stream or status
  W->>Q: claim job
  W->>D: read attempt and assignment data
  W->>S: run script in student or grading database
  W->>D: record execution and/or grading result
  W-->>Q: result or typed error
  A-->>C: owned job state and output
```

The API does not wait for SQL work before returning `202`. `JobService.submit` uses a pg-boss singleton key derived from user ID across all sandbox job types. A send that yields no ID returns HTTP 429; this is an admission mechanism, not a durable per-user lock in the application tables. The queue has a one-retry limit and 120-second expiry; maintenance has no retries and a 600-second expiry. The sandbox worker has configurable local concurrency (default 4), batch size one, and a configurable poll interval (default 2 seconds). [Sources: `apps/api/src/services/sandbox/job.service.ts`, `apps/api/src/queue/boss.ts`, `apps/api/src/worker.ts`.]

`GET /sandbox/jobs/:jobId` and its SSE variant read the job from pg-boss and compare `job.data.userId` with the authenticated user. Missing and unowned IDs both yield 404. SSE sends an initial status and polls every 500 ms, emits 10-second comment heartbeats, and ends after a terminal state or about 20 seconds. The browser uses SSE when available, then polls on stream error or its 60-second client deadline; polling increases its delay from 500 ms to at most 2 seconds and stops after 120 reads. Cancelling a browser request or closing SSE does not cancel the queued or running database job. [Sources: `apps/api/src/controllers/job.controller.ts`, `apps/web/src/services/sandbox.service.ts`.]

## Sandbox isolation and execution

`SandboxService` creates one template database per assignment from `sample_tables`, one login role per user, and one database per user and assignment. The role password is an HMAC of its name using `SANDBOX_ROLE_SECRET`. Template content is keyed by a SHA-256 hash stored as a database comment; a changed hash rebuilds the template. Advisory locks serialize creation for each student database and coordinate template rebuilds with clones. Reset drops and reclones the student's database. A grading submission gets a separate database and role named from the submission ID and is removed in a `finally` path. [Sources: `apps/api/src/services/sandbox/sandbox.service.ts`, `apps/api/src/services/sandbox/sandboxDb.ts`, `apps/api/src/services/grading/grading.service.ts`.]

Clones revoke database and public schema access from `PUBLIC`, transfer public objects and schema ownership to the designated role, and limit database connections to five; roles have a connection limit of three, `NOINHERIT`, `NOCREATEDB`, and `NOCREATEROLE`. Role-level resource settings are attempted, but PostgreSQL permission error `42501` is logged and ignored. The worker also tries to revoke public connect on `postgres` and `template1`; those failures are logged. Isolation therefore depends on successful provisioning, privileges of the sandbox administrator, instance settings, and separation of the sandbox instance. The role is the SQL security boundary; there is no SQL statement allowlist. [Source: `apps/api/src/services/sandbox/sandbox.service.ts`.]

`runScript` splits SQL through `pgsql-parser`; parser failure falls back to treating the whole text as one statement. Statements run in order on one connection and stop at the first error. It does not wrap the whole script in an application transaction, so earlier successful statements can persist. Each statement reads cursor batches of 50 and caps returned rows at 1,000 or roughly 1,000,000 serialized bytes; the byte check occurs before adding a row, so one final row may take the total over the cap. `rowCount` becomes null when truncated. The worker-side deadline defaults to 15 seconds per connection, first requests backend cancellation, then termination after one second. Separate grading validation queries get separate deadlines. [Sources: `apps/api/src/services/sandbox/scriptRunner.ts`, `apps/api/src/services/sandbox/execution.service.ts`, `apps/api/src/services/grading/grading.service.ts`.]

Execution requires an attempt whose `sandbox_db` is recorded. It checks database size against a default 200 MiB threshold before execution; it does not continuously enforce a storage quota during a running script. Connection errors for a missing database or rejected role credentials become `SANDBOX_NOT_FOUND`; an oversized database becomes `QUOTA_EXCEEDED`. SQL errors are returned as statement results, while setup or infrastructure errors can fail the job. Successful, erroneous, and timed-out scripts are logged to `query_executions` with the submitted SQL. [Sources: `apps/api/src/services/sandbox/execution.service.ts`, `apps/api/src/worker.ts`.]

## Consistency and failure boundaries

The queue, application records, and sandbox databases are separate operations, without a transaction spanning them. Provisioning can create a database before `attempts.sandbox_db` is recorded; maintenance later looks for orphan databases. A failed grading attempt updates the submission to `failed` when possible and tries to drop its grading database and role. A completed submission with the same `job_id` is reused on retry, and `query_executions.job_id` prevents duplicate execution log rows. This does not make student SQL idempotent: retrying an execute job can run its SQL again. [Sources: `apps/api/src/services/sandbox/sandbox.service.ts`, `apps/api/src/services/sandbox/maintenance.service.ts`, `apps/api/src/services/grading/grading.service.ts`, `apps/api/src/repositories/{submission,queryExecution}.repository.ts`, `apps/api/migrations/1700000000006_job_idempotency.cjs`.]

The API and worker start independently. The API validates its environment and connects to the application database, then starts HTTP. The worker validates its own environment, connects to the app database, attempts sandbox instance hardening, registers queue consumers, and starts a small HTTP server for health and metrics. Both handle `SIGTERM` and `SIGINT` by closing listeners and pools, with forced-exit timers; only API shutdown closes active SSE streams. These paths do not implement automatic recovery of interrupted student SQL beyond pg-boss retry and later maintenance. [Sources: `apps/api/src/index.ts`, `apps/api/src/worker.ts`, `apps/api/src/utils/sseRegistry.ts`.]

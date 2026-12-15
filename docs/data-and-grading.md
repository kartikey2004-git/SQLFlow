# Data, grading, and consistency

The application database contains identities and sessions, assignments and test cases, attempts and execution history, submissions and evaluation results, hint history, pg-boss tables, and daily metric rollups. `apps/api/migrations/*.cjs` is the operational schema history; `packages/database/prisma/schema.prisma` supports the Better Auth Prisma client but currently omits some later migration fields. See [discrepancies](#verified-discrepancies). Student and grading databases live on the sandbox PostgreSQL connection configured for the worker. [Sources: `apps/api/migrations`, `packages/database/src`, `apps/api/src/services/sandbox/sandboxDb.ts`.]

## Domain records

| Record | Purpose and lifecycle | Source |
|---|---|---|
| `assignments` | Published, nondeleted rows are listed; `sample_tables` seeds sandbox templates. `solution_sql` is internal to hints. | `assignment.repository.ts`, migration `1700000000001_schema.cjs` |
| `test_cases` | Ordered expected outputs of type `table`, `single_value`, `column`, `row`, or `count`, optional validation SQL, weight, and hidden flag. | `testCase.repository.ts`, migrations `...0001`, `...0007` |
| `attempts` | Unique user/assignment pair; draft, count, completion, last activity, and provisioned sandbox database name. | `attempt.repository.ts`, migrations `...0001`, `...0007` |
| `query_executions` | One log record per run or grade job ID when available; stores full submitted SQL, status, duration, and row count. | `queryExecution.repository.ts`, migration `...0006` |
| `submissions` | Evaluation state and final score for a grading job; unique nonnull `job_id`. | `submission.repository.ts`, migrations `...0001`, `...0006`, `...0007` |
| `evaluation_results` | Per submission/case pass and optional visible-case reason; unique submission/case pair. | `evaluationResult.repository.ts` |
| `hint_requests` | Prompt query, returned hint, level, model/token metadata, and leak-check result. | `hintRequest.repository.ts` |
| `metrics_execution_daily`, `metrics_queue_daily` | Recomputable bucketed counts by UTC day. | migration `1700000000009_metrics_daily_rollups.cjs`, `services/metrics/rollup.service.ts` |

The database migrations define foreign keys and cascading deletes for dependent attempt, submission, evaluation, and hint records. `users` also has a soft-delete field, but Better Auth's enabled delete operation and cascade relationships should not be described as a complete personal-data erasure workflow without testing the specific auth path. SQL text is retained in `query_executions` and `submissions` until deletion through their respective lifecycle paths; routine cleanup deletes old execution logs, not submissions or hints. [Sources: migration `1700000000001_schema.cjs`, `packages/auth/src/auth.ts`, `apps/api/src/services/cleanup/cleanup.service.ts`.]

## Grading workflow

```mermaid
stateDiagram-v2
  [*] --> evaluating: submission created
  evaluating --> completed: cases evaluated and result stored
  evaluating --> failed: exception, best-effort update
  failed --> evaluating: same job retried
  completed --> completed: same job reused
```

`GradingService.gradeSubmission` requires an attempt and at least one test case. It inserts or finds a submission by job ID. A completed row returns stored results; a failed or cancelled row is returned to `evaluating` for another evaluation. Evaluation creates a fresh database from the assignment template, runs the student's whole script there, then either compares the final row-producing statement or runs each test case's `validation_sql` against the resulting database. Validation SQL runs under the grading role with a `pg_catalog, public` search path preamble. The script's first error fails all cases. [Sources: `apps/api/src/services/grading/grading.service.ts`, `apps/api/src/services/sandbox/sandbox.service.ts`.]

Actual and expected values are normalized before comparison: object keys are lowercased and sorted, outer string whitespace is trimmed, canonical numeric strings become numbers, and finite fractional numbers are rounded to six decimal places. Table rows are sorted, so table order is ignored while duplicate rows remain. `column` values are sorted with a separate numeric/string/null rule. The comparator checks row and column shapes for `table` and `row`, exactly one row and column for `single_value`, one column and matching values for `column`, and the first `count` value for `count`. These are the implemented comparison rules; they do not infer SQL equivalence or evaluate alternate input datasets. [Sources: `apps/api/src/services/grading/{normalizer,comparator}.service.ts`, unit tests `apps/api/tests/unit/{normalizer,comparator}.test.ts`.]

Each passing case contributes its numeric weight to a percentage rounded to two decimal places. A submission passes only if every case passes. The service upserts all per-case results, updates the submission to `completed`, and marks the attempt completed on an all-pass result. Hidden cases return pass/fail and ID but suppress the comparison reason and expected output. Case evaluation, result upsert, submission completion, and attempt completion are separate database operations; a crash between them can leave partially updated state. A retry of an already completed submission returns stored case results without rerunning SQL. [Sources: `apps/api/src/services/grading/grading.service.ts`, `apps/api/src/repositories/{evaluationResult,submission,attempt}.repository.ts`.]

## Provisioning, maintenance, and metrics

Template databases are rebuilt when the serialized `sample_tables` hash changes. Existing student databases are not migrated when a template changes; `initSandbox` returns the existing database unchanged, and `resetSandbox` reclones it. Seed updates are transactionally applied per assignment, replace all its test cases, and can soft-delete assignments absent from the seed only when `PRUNE=1`. The optional web revalidation call follows seeding; assignment list HTTP caching and the web page's revalidation interval can otherwise keep older listings visible temporarily. [Sources: `apps/api/src/services/sandbox/sandbox.service.ts`, `apps/api/scripts/seedAssignments.ts`, `apps/api/src/controllers/assignment.controller.ts`, `apps/web/src/app/assignments/page.tsx`.]

`POST /cleanup/perform` reconciles submissions left `evaluating` beyond five minutes, recomputes recent UTC daily metric buckets, deletes old query execution rows and expired auth sessions/verifications, then queues sandbox maintenance. The maintenance worker drops provisioned student databases whose `last_attempt_at` is older than the retention cutoff, unreferenced student databases after one hour, grading databases after 15 minutes, and roles that own no database. Failed individual drops are logged and skipped. The app cleanup runs synchronously before the endpoint returns; the sandbox part runs later through pg-boss and can be deduplicated by its singleton key. [Sources: `apps/api/src/services/cleanup/cleanup.service.ts`, `apps/api/src/services/sandbox/maintenance.service.ts`, `apps/api/src/queue/boss.ts`.]

The rollup deletes and rebuilds each day's execution and queue buckets inside a transaction guarded by a PostgreSQL transaction advisory lock. It excludes users with `%@loadtest.invalid` email in its source queries. The report script reads SQL sections from `apps/api/scripts/metrics/queries.sql`, computes S1–S4 using `apps/api/scripts/metrics/slos.ts`, and can return `no_data` below the specified sample counts. A report target is a code-defined threshold, not evidence of achieved service performance. Raw execution records can be deleted after rollup, so the retained buckets have coarser latency information. [Sources: `apps/api/src/services/metrics/rollup.service.ts`, `apps/api/scripts/metrics/{report,sections,slos}.ts`.]

## Verified discrepancies and limits

- `packages/database/prisma/schema.prisma` lacks `attempts.sandbox_db`, `attempts.sandbox_provisioned_at`, `test_cases.validation_sql`, `submissions.job_id`, and `query_executions.job_id` introduced by application migrations. The runtime repository queries use those columns; the generated Prisma schema does not describe the complete runtime database.
- `apps/api/migrations/1700000000002_sandbox_runner_role.cjs` is currently a no-op. Existing deployment prose describing a required `SANDBOX_DB_PASSWORD` for that migration is stale.
- The API exposes hidden test case names and IDs and grading pass/fail, while withholding expected values and reasons. Hidden cases are therefore partially observable.
- The SQL row cap can truncate the result used for grading. A larger correct result may compare against only its first 1,000 returned rows; grading does not reject a truncated result explicitly.
- `attempt_count` is updated by the browser after successful job completion, not atomically with server-side execution or grading. Other clients using the API may never increment it.
- `SANDBOX_MAX_DB_BYTES` is checked for Run but not on the grading database path, and its value is read through `Number(...)` without startup validation.

These are observations from the current working tree, not claims about deployed data. [Sources: migrations `...0002`, `...0006`, `...0007`; `packages/database/prisma/schema.prisma`; `apps/api/src/services/{content/assignment,sandbox/execution,grading/grading}.service.ts`; `apps/web/src/hooks/assignment/use-runner.ts`.]

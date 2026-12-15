# HTTP contracts and browser flows

All paths below are relative to the Express origin. The implemented routes are assembled in `apps/api/src/app.ts` and `apps/api/src/routes/*`; the DTO shapes are in `packages/types/src/index.ts`. Most application responses use `{success, statusCode, message, data, errors?}` through `ApiResponse`. Express body parsing errors and rate limiter responses use a similar but not identical shape. Better Auth `/auth/*` uses its own protocol. Unhandled errors return HTTP 500 with a generic message. [Sources: `apps/api/src/utils/{ApiResponse,ApiError}.ts`, `apps/api/src/app.ts`.]

## Cross-cutting behavior

The API requires a nonempty `CORS_ORIGIN`, uses credentialed CORS for that list, trusts one proxy hop, adds `nosniff`, `DENY` frame, and `no-referrer` headers, and records request duration. Better Auth mounts before `express.json`; other JSON routes use the Express parser. `requireAuth` resolves the Better Auth session from request headers. No route currently uses the defined `requireRole` middleware. Assignment reads and liveness endpoints are public; cleanup uses a separate shared token. Rate limiters use in-process storage keyed by authenticated user ID, so limits are per process and do not form a distributed quota. [Sources: `apps/api/src/app.ts`, `apps/api/src/middleware/{auth,rateLimit}.middleware.ts`, `packages/auth/src/auth.ts`.]

| Endpoint | Access and input | Observable result |
|---|---|---|
| `GET /assignments` | Public | Published, nondeleted summaries, newest first; `Cache-Control: public, max-age=60`. |
| `GET /assignments/:id` | Public; positive integer path ID | Detail including sample tables and test case metadata. Hidden case expected values are omitted. |
| `POST /sandbox/init`, `/sandbox/reset` | Session; `{assignmentId}` positive integer; 10 requests/minute | 202 and job ID for provision/rebuild. |
| `POST /sandbox/execute` | Session; `{assignmentId, query}`; query length 1–100,000; 30/minute | 202 and job ID; job output contains per-statement results. |
| `POST /sandbox/grade` | Same body; 15/minute | 202 and job ID; job output contains grade and case results. |
| `GET /sandbox/jobs/:jobId` | Session; owner; 240/minute | Current pg-boss state and output, or 404. |
| `GET /sandbox/jobs/:jobId/stream` | Session; owner; 240/minute | SSE `status` events, possible `error` event, and heartbeats. |
| `GET /progress/all` | Session | All stored attempts for the user, with assignment title. |
| `GET /progress/:assignmentId` | Session; positive integer ID | Reads or creates an attempt, then returns progress. |
| `PUT /progress/:assignmentId` | Session; positive integer ID; body read directly | Saves a string `lastQuery` truncated to 20,000 characters and increments if `incrementAttempt` is truthy. |
| `POST /hints` | Session; `{assignmentId, userQuery}` with at most 100,000 characters; 30/15 minutes | Generated or fallback hint; 501 if AI key absent. |
| `GET /hints/history` | Session; optional numeric `assignmentId` | Up to 20 recent hint records, newest first. |
| `POST /cleanup/perform` | `x-cleanup-authorization` equals `CLEANUP_TOKEN`; optional `daysToKeep` | Synchronous app cleanup and queued sandbox maintenance ID. Days clamp to 1–30, default 7. |
| `GET /cleanup/stats` | Same token | Counts from app and queue data. |
| `GET /livez` | Public | `{ok:true}` without dependency probe. |
| `GET /health` | Public | Application DB probe and queue lookup; 503 on probe failure. |
| `GET /metrics` | Header token when configured; otherwise unavailable in production | Prometheus registry. |

The table describes controller behavior, not additional guarantees. In particular, `PUT /progress` does not apply `ProgressUpdateSchema`, ignores `markCompleted`, and can create an attempt for an assignment ID before a separate published-assignment check. Successful grading is the path that marks completion. [Sources: `apps/api/src/controllers/progress.controller.ts`, `apps/api/src/services/progress/progress.service.ts`, `apps/api/src/services/grading/grading.service.ts`.]

## Authentication and authorization

`packages/auth/src/auth.ts` configures Better Auth with email/password sign-up and sign-in, minimum password length eight, automatic sign-in, optional Google and GitHub providers when both corresponding credentials exist, and user deletion. It maps Better Auth records to `users`, `sessions`, `accounts`, and `verifications` through Prisma. The `role` field defaults to `student` and cannot be supplied as a sign-up input. The API resolves sessions on protected routes; ownership checks are explicit for job reads and user IDs constrain progress and hint queries. There are no instructor or admin HTTP routes in the current route set. [Sources: `packages/auth/src/auth.ts`, `apps/api/src/middleware/auth.middleware.ts`, `apps/api/src/routes/*`.]

`GET /assignments/:id` withholds `solution_sql` and hidden expected values, but returns hidden case IDs, names, and `isHidden`. Visible expected values and all `sample_tables` are public. The hint service reads an internal assignment record, including `solution_sql`, to check generated text; that field is not returned by the assignment endpoint. [Sources: `apps/api/src/services/content/assignment.service.ts`, `apps/api/src/repositories/assignment.repository.ts`, `apps/api/src/services/hints/hint.service.ts`.]

## Browser journey

The product app lists assignments on a server page with `revalidate = 3600`, uses the public assignment API, and presents a client workspace at `/assignments/[id]`. `apps/web/src/proxy.ts` redirects requests for assignment detail and settings when a Better Auth session cookie is absent; this is a navigation check, while the API verifies sessions for protected operations. Opening an assignment loads its detail and progress and calls sandbox initialization. The editor uses Monaco with schema suggestions, and switches to a textarea for coarse pointers on narrow screens. [Sources: `apps/web/src/app/assignments/{page.tsx,[id]/page.tsx}`, `apps/web/src/proxy.ts`, `apps/web/src/hooks/assignment/use-sandbox.ts`, `apps/web/src/components/editor/SQLEditor.tsx`.]

Run and Submit enqueue different jobs. After terminal success the client records `lastQuery` and increments `attemptCount`; a client failure or navigation before that mutation can leave a completed server job without a corresponding attempt-count increment. Drafts are debounced and flushed on teardown or `beforeunload` on a best-effort basis. Reset rebuilds sandbox state and clears the displayed execution and grading mutations, but does not erase the attempt row or completion state. Hint requests are separate, synchronous API calls. [Sources: `apps/web/src/hooks/assignment/{use-runner,use-progress,use-draft-autosave}.ts`, `apps/web/src/services/sandbox.service.ts`, `apps/api/src/services/sandbox/sandbox.service.ts`.]

`apiRequest` includes credentials, applies a 30-second fetch deadline, expects JSON, and redirects a browser to `/login?next=...` on 401. The sandbox client uses `EventSource` with credentials, falls back to polling, and interprets a completed job with an `output.error` as a failure. With `API_ORIGIN` configured, Next rewrites `/auth/*` and `/api/*` to the API; `NEXT_PUBLIC_API_URL` must point at the intended browser-facing base URL. The server-side assignment fetch can instead use `API_ORIGIN`. A separate `POST /revalidate` accepts `x-revalidate-secret` and invalidates the assignment tag; the seed script calls it only when both URL and secret are configured. [Sources: `apps/web/src/services/{http,sandbox,assignment}.ts`, `apps/web/src/lib/config.ts`, `apps/web/next.config.ts`, `apps/web/src/app/revalidate/route.ts`, `apps/api/scripts/seedAssignments.ts`.]

## Hints

The hint provider is enabled only with `GOOGLE_GENERATIVE_AI_API_KEY`; it selects `HINT_MODEL` or its built-in default and can optionally use Google Search when `HINT_WEB_SEARCH=true`. The service checks 10 stored hints in the preceding hour and four per user/assignment before generation. It supplies the question, sample schema, student query, and recent hint history to the model. Generated text is rejected if it resembles a `SELECT ... FROM` fragment or exceeds the implemented overlap/similarity thresholds against `solution_sql`. After up to three generated candidates it stores and returns a fixed fallback. Quota-like provider errors become 429. These are heuristic leak checks, not a proof that a hint cannot reveal an answer; the counters are read then written without a transaction, so concurrent calls can exceed the stated limits. [Sources: `apps/api/src/services/hints/{hint,leakDetection}.service.ts`, `apps/api/src/services/ai/hint.provider.ts`, `apps/api/src/repositories/hintRequest.repository.ts`.]

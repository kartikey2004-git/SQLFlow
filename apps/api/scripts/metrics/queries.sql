
-- name: funnel
WITH cohort AS (
  SELECT a.id
  FROM attempts a
  WHERE a.created_at >= now() - $1::interval
    AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
)
SELECT
  (SELECT count(*) FROM users u
     WHERE u.created_at >= now() - $1::interval AND u.role = 'student'
       AND u.email NOT LIKE '%@loadtest.invalid') AS signups,
  (SELECT count(*) FROM cohort) AS attempts_started,
  (SELECT count(*) FROM cohort c WHERE EXISTS (SELECT 1 FROM query_executions q WHERE q.attempt_id = c.id)) AS ran_query,
  (SELECT count(*) FROM cohort c WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.attempt_id = c.id)) AS submitted,
  (SELECT count(*) FROM cohort c WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.attempt_id = c.id AND s.passed)) AS passed;

-- name: assignment_completion
WITH cohort AS (
  SELECT a.id, a.assignment_id, a.attempt_count, a.created_at, a.status
  FROM attempts a
  WHERE a.created_at >= now() - $1::interval
    AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
),
first_pass AS (
  SELECT s.attempt_id, min(s.submitted_at) AS first_pass_at
  FROM submissions s
  WHERE s.passed
  GROUP BY s.attempt_id
)
SELECT
  asg.id AS assignment_id,
  asg.title,
  count(c.id) AS started,
  count(c.id) FILTER (WHERE c.status = 'completed') AS completed,
  round(100.0 * count(c.id) FILTER (WHERE c.status = 'completed') / NULLIF(count(c.id), 0), 1) AS completion_pct,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY c.attempt_count) FILTER (WHERE c.status = 'completed') AS median_attempts_to_solve,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM fp.first_pass_at - c.created_at))
    FILTER (WHERE fp.first_pass_at IS NOT NULL) AS median_seconds_to_first_pass
FROM cohort c
JOIN assignments asg ON asg.id = c.assignment_id
LEFT JOIN first_pass fp ON fp.attempt_id = c.id
GROUP BY asg.id, asg.title
ORDER BY started DESC;

-- name: hint_usage
WITH solved AS (
  SELECT a.user_id, a.assignment_id
  FROM attempts a
  WHERE a.status = 'completed' AND a.completed_at >= now() - $1::interval
    AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
)
SELECT
  asg.title,
  count(*) AS solved,
  round(avg(h.hints), 2) AS avg_hints_per_solved,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY h.hints) AS median_hints_per_solved,
  round(100.0 * count(*) FILTER (WHERE h.hints = 0) / NULLIF(count(*), 0), 1) AS solved_without_hint_pct
FROM solved s
JOIN assignments asg ON asg.id = s.assignment_id
CROSS JOIN LATERAL (
  SELECT count(*)::int AS hints
  FROM hint_requests hr
  WHERE hr.user_id = s.user_id AND hr.assignment_id = s.assignment_id
) h
GROUP BY asg.title
ORDER BY solved DESC;

-- name: hint_quality
SELECT
  count(*) AS hint_requests,
  round(100.0 * count(*) FILTER (WHERE hr.leak_check_passed) / NULLIF(count(*), 0), 2) AS leak_check_pass_pct,
  round(avg(hr.input_tokens + hr.output_tokens), 0) AS avg_tokens_per_hint
FROM hint_requests hr
WHERE hr.created_at >= now() - $1::interval
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = hr.user_id AND u.email LIKE '%@loadtest.invalid');

-- name: exec_latency
WITH runs AS (
  SELECT
    q.status,
    q.duration_ms,
    CASE WHEN q.job_id IS NOT NULL AND EXISTS (SELECT 1 FROM submissions s WHERE s.job_id = q.job_id)
         THEN 'grade' ELSE 'execute' END AS kind
  FROM query_executions q
  JOIN attempts a ON a.id = q.attempt_id
  WHERE q.created_at >= now() - $1::interval AND q.duration_ms IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
)
SELECT
  kind,
  count(*) AS runs,
  round(100.0 * count(*) FILTER (WHERE status = 'timeout') / NULLIF(count(*), 0), 2) AS timeout_pct,
  round(100.0 * count(*) FILTER (WHERE status = 'error') / NULLIF(count(*), 0), 2) AS student_error_pct,
  percentile_cont(0.50) WITHIN GROUP (ORDER BY duration_ms) AS p50_ms,
  percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms) AS p95_ms,
  percentile_cont(0.99) WITHIN GROUP (ORDER BY duration_ms) AS p99_ms
FROM runs
GROUP BY kind
ORDER BY kind;

-- name: exec_latency_by_assignment
SELECT
  asg.title,
  count(*) AS runs,
  round(100.0 * count(*) FILTER (WHERE q.status = 'timeout') / NULLIF(count(*), 0), 2) AS timeout_pct,
  percentile_cont(0.50) WITHIN GROUP (ORDER BY q.duration_ms) AS p50_ms,
  percentile_cont(0.95) WITHIN GROUP (ORDER BY q.duration_ms) AS p95_ms,
  percentile_cont(0.99) WITHIN GROUP (ORDER BY q.duration_ms) AS p99_ms
FROM query_executions q
JOIN attempts a ON a.id = q.attempt_id
JOIN assignments asg ON asg.id = a.assignment_id
WHERE q.created_at >= now() - $1::interval AND q.duration_ms IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
GROUP BY asg.title
ORDER BY runs DESC;

-- name: select_latency
SELECT
  count(*) AS selects,
  count(*) FILTER (WHERE q.duration_ms <= 1000 AND q.status <> 'timeout') AS under_1s,
  round(100.0 * count(*) FILTER (WHERE q.duration_ms <= 1000 AND q.status <> 'timeout') / NULLIF(count(*), 0), 2) AS under_1s_pct,
  percentile_cont(0.95) WITHIN GROUP (ORDER BY q.duration_ms) AS p95_ms
FROM query_executions q
JOIN attempts a ON a.id = q.attempt_id
WHERE q.created_at >= now() - $1::interval
  AND q.duration_ms IS NOT NULL
  AND q.sql_text ~* '^\s*(with|select)\s'
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid');

-- name: queue_wait
SELECT
  j.data->>'type' AS job_type,
  count(*) AS jobs,
  round(percentile_cont(0.50) WITHIN GROUP (ORDER BY extract(epoch FROM j.started_on - j.created_on))::numeric, 3) AS wait_p50_s,
  round(percentile_cont(0.95) WITHIN GROUP (ORDER BY extract(epoch FROM j.started_on - j.created_on))::numeric, 3) AS wait_p95_s,
  round(percentile_cont(0.99) WITHIN GROUP (ORDER BY extract(epoch FROM j.started_on - j.created_on))::numeric, 3) AS wait_p99_s,
  round(percentile_cont(0.50) WITHIN GROUP (ORDER BY extract(epoch FROM j.completed_on - j.started_on))::numeric, 3) AS run_p50_s,
  round(percentile_cont(0.95) WITHIN GROUP (ORDER BY extract(epoch FROM j.completed_on - j.started_on))::numeric, 3) AS run_p95_s,
  count(*) FILTER (WHERE j.state = 'failed') AS failed_jobs
FROM pgboss.job j
WHERE j.name = 'sandbox_jobs'
  AND j.started_on IS NOT NULL
  AND j.completed_on >= now() - $1::interval
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = (j.data->>'userId')::bigint AND u.email LIKE '%@loadtest.invalid')
GROUP BY 1
ORDER BY jobs DESC;

-- name: queue_utilization
-- params: window, capacity
SELECT
  round(100.0 * sum(extract(epoch FROM j.completed_on - j.started_on))
        / NULLIF(extract(epoch FROM $1::interval) * $2::int, 0), 2) AS utilization_pct,
  count(*) AS jobs_in_window
FROM pgboss.job j
WHERE j.name = 'sandbox_jobs'
  AND j.started_on IS NOT NULL
  AND j.completed_on >= now() - $1::interval
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = (j.data->>'userId')::bigint AND u.email LIKE '%@loadtest.invalid');

-- name: queue_state_now
-- params:
SELECT j.state::text AS state, count(*) AS jobs
FROM pgboss.job j
WHERE j.name = 'sandbox_jobs'
GROUP BY j.state
ORDER BY j.state;

-- name: submissions_reliability
SELECT
  count(*) AS submissions,
  count(*) FILTER (WHERE s.status = 'completed') AS completed,
  count(*) FILTER (WHERE s.status = 'failed') AS failed,
  count(*) FILTER (WHERE s.status = 'failed' AND s.error_message LIKE 'Reconciled:%') AS reconciled_stuck,
  round(100.0 * count(*) FILTER (WHERE s.status = 'completed')
        / NULLIF(count(*) FILTER (WHERE s.status IN ('completed', 'failed')), 0), 3) AS success_pct
FROM submissions s
JOIN attempts a ON a.id = s.attempt_id
WHERE s.submitted_at >= now() - $1::interval
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid');

-- name: stuck_evaluating_now
-- params:
SELECT count(*) AS stuck_evaluating
FROM submissions
WHERE status = 'evaluating' AND submitted_at < now() - interval '5 minutes';

-- name: app_db_connections
-- params:
SELECT
  count(*) AS connections,
  current_setting('max_connections')::int AS max_connections,
  round(100.0 * count(*) / current_setting('max_connections')::int, 1) AS used_pct
FROM pg_stat_activity
WHERE datname = current_database();

-- name: sandbox_connections
-- db: sandbox
-- params:
SELECT
  count(*) FILTER (WHERE datname ~ '^(student_u|grade_s)') AS student_and_grading_connections,
  count(*) AS total_backends,
  current_setting('max_connections')::int AS max_connections,
  round(100.0 * count(*) / current_setting('max_connections')::int, 1) AS used_pct
FROM pg_stat_activity;

-- name: sandbox_db_sizes
-- db: sandbox
-- params: cap_bytes
WITH s AS (
  SELECT datname, pg_database_size(datname) AS bytes
  FROM pg_database
  WHERE datname ~ '^student_u'
)
SELECT
  count(*) AS student_databases,
  percentile_cont(0.50) WITHIN GROUP (ORDER BY bytes) AS p50_bytes,
  percentile_cont(0.95) WITHIN GROUP (ORDER BY bytes) AS p95_bytes,
  max(bytes) AS max_bytes,
  count(*) FILTER (WHERE bytes > $1::bigint) AS over_cap,
  round(100.0 * count(*) FILTER (WHERE bytes > $1::bigint) / NULLIF(count(*), 0), 2) AS over_cap_pct
FROM s;

-- name: rollup_coverage
-- params:
SELECT count(DISTINCT day) AS days_with_data,
       min(day) AS first_day,
       max(day) AS last_day
FROM metrics_execution_daily;

-- name: rollup_select_latency
WITH b AS (
  SELECT duration_bucket_ms, sum(runs)::bigint AS r
  FROM metrics_execution_daily
  WHERE is_select AND day >= (now() - $1::interval)::date
  GROUP BY duration_bucket_ms
),
c AS (
  SELECT duration_bucket_ms, r, sum(r) OVER (ORDER BY duration_bucket_ms) AS cum, sum(r) OVER () AS tot
  FROM b
)
SELECT
  coalesce(sum(r), 0) AS selects,
  round(100.0 * coalesce(sum(r) FILTER (WHERE duration_bucket_ms <= 1000), 0) / NULLIF(sum(r), 0), 2) AS under_1s_pct,
  min(duration_bucket_ms) FILTER (WHERE cum >= 0.95 * tot) AS p95_bucket_ms
FROM c;

-- name: rollup_queue_wait
WITH b AS (
  SELECT wait_bucket_ms, sum(runs)::bigint AS r
  FROM metrics_queue_daily
  WHERE job_type = 'execute_query' AND day >= (now() - $1::interval)::date
  GROUP BY wait_bucket_ms
),
c AS (
  SELECT wait_bucket_ms, r, sum(r) OVER (ORDER BY wait_bucket_ms) AS cum, sum(r) OVER () AS tot
  FROM b
)
SELECT
  coalesce(sum(r), 0) AS jobs,
  min(wait_bucket_ms) FILTER (WHERE cum >= 0.5 * tot) AS wait_p50_bucket_ms,
  min(wait_bucket_ms) FILTER (WHERE cum >= 0.95 * tot) AS wait_p95_bucket_ms
FROM c;

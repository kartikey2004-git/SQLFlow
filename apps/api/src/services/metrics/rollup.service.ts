import { pool } from "@sql-learn/database";
import { logger } from "../../utils/logger";


const UTC_DAY_LO = "(($1::date)::timestamp AT TIME ZONE 'UTC')";
const UTC_DAY_HI = "((($1::date) + 1)::timestamp AT TIME ZONE 'UTC')";

const EXECUTION_INSERT = `
INSERT INTO metrics_execution_daily (day, kind, is_select, status, duration_bucket_ms, runs)
SELECT $1::date, x.kind, x.is_select, x.status, x.bucket, count(*)
FROM (
  SELECT
    q.status,
    CASE WHEN q.job_id IS NOT NULL AND EXISTS (SELECT 1 FROM submissions s WHERE s.job_id = q.job_id)
         THEN 'grade' ELSE 'execute' END AS kind,
    (q.sql_text ~* '^\\s*(with|select)\\s') AS is_select,
    CASE
      WHEN q.duration_ms <= 50 THEN 50
      WHEN q.duration_ms <= 100 THEN 100
      WHEN q.duration_ms <= 250 THEN 250
      WHEN q.duration_ms <= 500 THEN 500
      WHEN q.duration_ms <= 1000 THEN 1000
      WHEN q.duration_ms <= 2000 THEN 2000
      WHEN q.duration_ms <= 5000 THEN 5000
      WHEN q.duration_ms <= 15000 THEN 15000
      ELSE 999999
    END AS bucket
  FROM query_executions q
  JOIN attempts a ON a.id = q.attempt_id
  WHERE q.created_at >= ${UTC_DAY_LO} AND q.created_at < ${UTC_DAY_HI}
    AND q.duration_ms IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.email LIKE '%@loadtest.invalid')
) x
GROUP BY x.kind, x.is_select, x.status, x.bucket`;

const QUEUE_INSERT = `
INSERT INTO metrics_queue_daily (day, job_type, wait_bucket_ms, runs)
SELECT $1::date, x.job_type, x.bucket, count(*)
FROM (
  SELECT
    j.data->>'type' AS job_type,
    CASE
      WHEN j.wait_ms <= 250 THEN 250
      WHEN j.wait_ms <= 500 THEN 500
      WHEN j.wait_ms <= 1000 THEN 1000
      WHEN j.wait_ms <= 1500 THEN 1500
      WHEN j.wait_ms <= 2000 THEN 2000
      WHEN j.wait_ms <= 2500 THEN 2500
      WHEN j.wait_ms <= 3000 THEN 3000
      WHEN j.wait_ms <= 5000 THEN 5000
      WHEN j.wait_ms <= 10000 THEN 10000
      WHEN j.wait_ms <= 60000 THEN 60000
      ELSE 999999999
    END AS bucket
  FROM (
    SELECT j.*, extract(epoch FROM j.started_on - j.created_on) * 1000 AS wait_ms
    FROM pgboss.job j
    WHERE j.name = 'sandbox_jobs'
      AND j.started_on IS NOT NULL
      AND j.completed_on >= ${UTC_DAY_LO} AND j.completed_on < ${UTC_DAY_HI}
  ) j
  WHERE NOT EXISTS (
    SELECT 1 FROM users u WHERE u.id = (j.data->>'userId')::bigint AND u.email LIKE '%@loadtest.invalid'
  )
) x
GROUP BY x.job_type, x.bucket`;

export interface RollupResult {
  days: string[];
  executionRows: number;
  queueRows: number;
}

export function rollupDays(daysToKeep: number, now: Date = new Date()): string[] {
  const days: string[] = [];
  for (let i = 0; i <= daysToKeep; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export class MetricsRollupService {
  static async rollupRecentDays(daysToKeep: number, now?: Date): Promise<RollupResult> {
    const pending = await pool.query<{ day: string }>(
      `SELECT DISTINCT (created_at AT TIME ZONE 'UTC')::date::text AS day
         FROM query_executions
        WHERE created_at < now() - make_interval(days => $1::int)`,
      [daysToKeep],
    );
    const days = [...new Set([...rollupDays(daysToKeep, now), ...pending.rows.map((r) => r.day)])].sort().reverse();
    const result: RollupResult = { days, executionRows: 0, queueRows: 0 };

    for (const day of days) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext('metrics_daily_rollup'))");
        await client.query("DELETE FROM metrics_execution_daily WHERE day = $1", [day]);
        await client.query("DELETE FROM metrics_queue_daily WHERE day = $1", [day]);
        const exec = await client.query(EXECUTION_INSERT, [day]);
        const queue = await client.query(QUEUE_INSERT, [day]);
        await client.query("COMMIT");
        result.executionRows += exec.rowCount ?? 0;
        result.queueRows += queue.rowCount ?? 0;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        logger.error({ err, day }, "Metrics rollup failed for day");
        throw err;
      } finally {
        client.release();
      }
    }

    logger.info(result, "Metrics daily rollup finished");
    return result;
  }
}

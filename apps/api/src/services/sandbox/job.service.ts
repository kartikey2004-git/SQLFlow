import { randomUUID } from "node:crypto";
import { pool } from "@sql-learn/database";
import type { SandboxJobPayload, SandboxJobOutput } from "../../queue/types";
import { ApiError } from "../../utils/ApiError";
import { eventNameByJobType, inngest } from "../../workflows/client";

export interface JobStatusDTO {
  jobId: string;
  state: "created" | "active" | "completed" | "cancelled" | "failed";
  output: SandboxJobOutput | null;
}

type JobRow = {
  id: string;
  payload: SandboxJobPayload;
  state: JobStatusDTO["state"];
  output: SandboxJobOutput | null;
};

const status = (row: JobRow): JobStatusDTO => ({
  jobId: row.id,
  state: row.state,
  output: row.output,
});

export const JobService = {
  async submit(
    payload: SandboxJobPayload,
    idempotencyKey?: string,
  ): Promise<string> {
    if (
      idempotencyKey &&
      (idempotencyKey.length > 200 || idempotencyKey.length < 8)
    ) {
      throw new ApiError(
        400,
        "Idempotency-Key must be between 8 and 200 characters",
      );
    }

    const id = randomUUID();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      if (idempotencyKey) {
        const existing = await client.query<{ id: string; matches: boolean }>(
          "SELECT id, payload = $3::jsonb AS matches FROM app_jobs WHERE user_id = $1 AND idempotency_key = $2",
          [payload.userId, idempotencyKey, JSON.stringify(payload)],
        );

        if (existing.rows[0]) {
          if (!existing.rows[0].matches)
            throw new ApiError(
              409,
              "Idempotency-Key was already used for another request",
            );
          await client.query("COMMIT");

          return existing.rows[0].id;
        }
      }

      await client.query(
        `INSERT INTO app_jobs (id, user_id, assignment_id, type, payload, idempotency_key)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          id,
          payload.userId,
          payload.assignmentId,
          payload.type,
          JSON.stringify(payload),
          idempotencyKey ?? null,
        ],
      );

      await client.query(
        "INSERT INTO app_outbox (id, job_id, event_name) VALUES ($1, $2, $3)",
        [id, id, eventNameByJobType[payload.type]],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");

      if ((error as { code?: string }).code === "23505") {
        if (idempotencyKey) {
          const existing = await pool.query<{ id: string; matches: boolean }>(
            "SELECT id, payload = $3::jsonb AS matches FROM app_jobs WHERE user_id = $1 AND idempotency_key = $2",
            [payload.userId, idempotencyKey, JSON.stringify(payload)],
          );

          if (existing.rows[0]) {
            if (!existing.rows[0].matches)
              throw new ApiError(
                409,
                "Idempotency-Key was already used for another request",
              );

            return existing.rows[0].id;
          }
        }

        throw new ApiError(
          429,
          "You already have a query or submission in progress - wait for it to finish",
        );
      }

      throw error;
    } finally {
      client.release();
    }

    await this.publishPending(1).catch(() => {});

    return id;
  },

  async getStatus(
    jobId: string,
    userId?: number,
  ): Promise<JobStatusDTO | null> {
    const result = await pool.query<JobRow>(
      `SELECT id, state, output FROM app_jobs WHERE id = $1 AND ($2::bigint IS NULL OR user_id = $2)`,
      [jobId, userId ?? null],
    );

    return result.rows[0] ? status(result.rows[0]) : null;
  },

  async claim(
    jobId: string,
    expectedType: SandboxJobPayload["type"],
  ): Promise<SandboxJobPayload | null> {
    const result = await pool.query<{ payload: SandboxJobPayload }>(
      `UPDATE app_jobs SET state = 'active', started_at = now(), updated_at = now()
       WHERE id = $1 AND type = $2 AND state = 'created' RETURNING payload`,
      [jobId, expectedType],
    );

    return result.rows[0]?.payload ?? null;
  },

  async finish(jobId: string, output: SandboxJobOutput): Promise<void> {
    await pool.query(
      `UPDATE app_jobs SET state = $2, output = $3::jsonb, finished_at = now(), updated_at = now()
       WHERE id = $1 AND state = 'active'`,
      [jobId, output.error ? "failed" : "completed", JSON.stringify(output)],
    );
  },

  async publishPending(limit = 50): Promise<number> {
    const rows = await pool.query<{
      id: string;
      event_name: string;
      user_id: number;
      assignment_id: number;
    }>(
      `SELECT o.id, o.event_name, j.user_id, j.assignment_id FROM app_outbox o
       JOIN app_jobs j ON j.id = o.job_id
       WHERE o.published_at IS NULL AND j.state = 'created'
       ORDER BY o.created_at LIMIT $1`,
      [limit],
    );

    let published = 0;

    for (const row of rows.rows) {
      await inngest.send({
        id: row.id,
        name: row.event_name,
        data: {
          jobId: row.id,
          attemptKey: `${row.user_id}:${row.assignment_id}`,
          // A student's assignments share one sandbox, so their sandbox jobs run one at a time.
          lockKey: row.event_name.startsWith("hints/")
            ? `hint:${row.user_id}:${row.assignment_id}`
            : `sandbox:${row.user_id}`,
        },
      });

      await pool.query(
        "UPDATE app_outbox SET published_at = now() WHERE id = $1",
        [row.id],
      );

      published++;
    }

    return published;
  },

  async failStale(minutes = 10): Promise<number> {
    const result = await pool.query(
      `UPDATE app_jobs SET state = 'failed', finished_at = now(), updated_at = now(),
         output = '{"error":{"type":"INTERRUPTED","message":"Execution was interrupted. Reset the sandbox before retrying.","statusCode":500}}'::jsonb
       WHERE state = 'active' AND updated_at < now() - ($1::int * interval '1 minute')`,
      [minutes],
    );

    return result.rowCount ?? 0;
  },
};

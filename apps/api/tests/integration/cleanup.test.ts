import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "@sql-learn/database";
import request from "supertest";
import { createApp } from "../../src/app";
import { MetricsRollupService } from "../../src/services/metrics/rollup.service";
import { JobService } from "../../src/services/sandbox/job.service";

const app = createApp();

describe("Cleanup endpoints (fail-closed authorization)", () => {
  it("records job timing and rolls up queue wait from current jobs", async () => {
    const id = randomUUID();
    const user = await pool.query<{ id: number }>(
      "INSERT INTO users (email, display_name) VALUES ($1, 'Metrics test') RETURNING id",
      [`metrics_${id}@example.com`],
    );

    const assignment = await pool.query<{ id: number }>(
      "INSERT INTO assignments (title, question) VALUES ($1, 'Metrics test') RETURNING id",
      [`Metrics test ${id}`],
    );

    const userId = Number(user.rows[0]!.id);
    const assignmentId = Number(assignment.rows[0]!.id);
    const payload = { type: "execute_query" as const, userId, assignmentId, query: "SELECT 1" };

    try {
      await pool.query(
        `INSERT INTO app_jobs (id, user_id, assignment_id, type, payload, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now() - interval '1 second')`,
        [id, userId, assignmentId, payload.type, JSON.stringify(payload)],
      );

      expect(await JobService.claim(id, payload.type)).toMatchObject(payload);
      await JobService.finish(id, { error: { type: "TEST", message: "fixture", statusCode: 500 } });

      const timing = await pool.query<{ started_at: Date | null; finished_at: Date | null }>(
        "SELECT started_at, finished_at FROM app_jobs WHERE id = $1",
        [id],
      );

      expect(timing.rows[0]?.started_at).not.toBeNull();
      expect(timing.rows[0]?.finished_at).not.toBeNull();

      const result = await MetricsRollupService.rollupRecentDays(1);
      expect(result.queueRows).toBeGreaterThan(0);
      const queue = await pool.query<{ runs: string }>(
        "SELECT sum(runs)::text AS runs FROM metrics_queue_daily WHERE job_type = 'execute_query' AND day = (now() AT TIME ZONE 'UTC')::date",
      );

      expect(Number(queue.rows[0]?.runs)).toBeGreaterThan(0);
    } finally {
      await pool.query("DELETE FROM users WHERE id = $1", [userId]);
      await pool.query("DELETE FROM assignments WHERE id = $1", [assignmentId]);
      await MetricsRollupService.rollupRecentDays(1);
    }
  });

  it("rejects requests with no authorization header", async () => {
    const res = await request(app).get("/cleanup/stats");
    expect(res.status).toBe(403);
  });

  it("rejects requests with the wrong token", async () => {
    const res = await request(app).get("/cleanup/stats").set("x-cleanup-authorization", "wrong-token");
    expect(res.status).toBe(403);
  });

  it("rejects an empty-string token header (must not equal an empty CLEANUP_TOKEN)", async () => {
    const res = await request(app).get("/cleanup/stats").set("x-cleanup-authorization", "");
    expect(res.status).toBe(403);
  });

  it("accepts the correct token", async () => {
    const res = await request(app)
      .get("/cleanup/stats")
      .set("x-cleanup-authorization", process.env.CLEANUP_TOKEN!);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty("provisionedSandboxes");
  });
});

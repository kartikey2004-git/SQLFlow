import { Registry, Histogram, Counter, Gauge, collectDefaultMetrics } from "prom-client";
import { pool } from "@sql-learn/database";

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpRequestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [registry],
});

export const queryExecutionDuration = new Histogram({
  name: "query_execution_duration_seconds",
  help: "Sandbox SQL query execution duration in seconds",
  labelNames: ["status"],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 3, 5],
  registers: [registry],
});

export const queryTimeoutTotal = new Counter({
  name: "query_timeout_total",
  help: "Count of sandbox query executions that hit the statement timeout - a proxy for adversarial/expensive queries",
  registers: [registry],
});

new Gauge({
  name: "sandbox_job_count",
  help: "Current durable sandbox jobs by state",
  labelNames: ["state"],
  registers: [registry],
  async collect() {
    try {
      const result = await pool.query<{ state: string; count: string }>(
        "SELECT state, count(*) FROM app_jobs WHERE state IN ('created', 'active', 'failed') GROUP BY state",
      );

      this.reset();
      for (const row of result.rows) this.set({ state: row.state }, Number(row.count));
    } catch {
      return;
    }
  },
});

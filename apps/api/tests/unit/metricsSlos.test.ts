import { describe, expect, it } from "vitest";
import { rollupDays } from "../../src/services/metrics/rollup.service";
import { parseSections, paramValues } from "../../scripts/metrics/sections";
import {
  apiAvailabilityFromMetrics,
  errorBudgetMinutes,
  evaluateSlos,
  windowToDays,
} from "../../scripts/metrics/slos";

describe("parseSections", () => {
  it("splits named sections and reads db and params directives", () => {
    const sections = parseSections(`
-- header comment
-- name: alpha
-- Some comment
SELECT 1;

-- name: beta
-- db: sandbox
-- params: cap_bytes
SELECT 2;
`);

    expect(sections.map((s) => s.name)).toEqual(["alpha", "beta"]);
    expect(sections[0]).toMatchObject({ target: "app", params: ["window"] });
    expect(sections[1]).toMatchObject({ target: "sandbox", params: ["cap_bytes"] });
    expect(sections[1]!.sql).toContain("SELECT 2;");
  });

  it("treats an empty params directive as no parameters", () => {
    const [s] = parseSections("-- name: x\n-- params:\nSELECT 1;");
    expect(s!.params).toEqual([]);
  });

  it("rejects duplicate names, unknown params, unknown dbs and empty sections", () => {
    expect(() => parseSections("-- name: a\nSELECT 1;\n-- name: a\nSELECT 2;")).toThrow(/duplicate/);
    expect(() => parseSections("-- name: a\n-- params: nope\nSELECT 1;")).toThrow(/unknown param/);
    expect(() => parseSections("-- name: a\n-- db: mysql\nSELECT 1;")).toThrow(/unknown db/);
    expect(() => parseSections("-- name: a\n-- only comments\n")).toThrow(/no SQL/);
  });

  it("binds params in declared order", () => {
    const [s] = parseSections("-- name: q\n-- params: capacity, window\nSELECT 1;");
    expect(paramValues(s!, { window: "7 days", capacity: 8, cap_bytes: 0 })).toEqual([8, "7 days"]);
  });

  it("parses the shipped queries.sql without errors", async () => {
    const { readFileSync } = await import("node:fs");
    const { join, dirname } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const here = dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(join(here, "../../scripts/metrics/queries.sql"), "utf8");
    const sections = parseSections(text);
    expect(sections.length).toBeGreaterThan(10);
    expect(sections.find((s) => s.name === "sandbox_db_sizes")).toMatchObject({ target: "sandbox", params: ["cap_bytes"] });
  });
});

describe("evaluateSlos", () => {
  const ctx = { useRollup: false, apiAvailabilityPct: 99.9, apiSampleRequests: 1000 };

  it("marks a result met or breached against its target", () => {
    const results = evaluateSlos(
      {
        select_latency: [{ selects: 200, under_1s_pct: 96.5, p95_ms: 800 }],
        submissions_reliability: [{ completed: 500, failed: 2, reconciled_stuck: 1, success_pct: 99.6 }],
        queue_wait: [{ job_type: "execute_query", jobs: 300, wait_p50_s: 0.1, wait_p95_s: 3.5 }],
      },
      ctx,
    );

    expect(results.find((r) => r.id === "S1")!.status).toBe("met");
    expect(results.find((r) => r.id === "S2")!.status).toBe("met");
    expect(results.find((r) => r.id === "S3")!.status).toBe("met");
    expect(results.find((r) => r.id === "S4")!.status).toBe("breached");
  });

  it("reports no_data instead of passing when the sample is too small", () => {
    const results = evaluateSlos(
      { select_latency: [{ selects: 3, under_1s_pct: 100, p95_ms: 10 }] },
      { useRollup: false, apiAvailabilityPct: null, apiSampleRequests: null },
    );

    expect(results.find((r) => r.id === "S1")!.status).toBe("no_data");
    expect(results.find((r) => r.id === "S3")!.status).toBe("no_data");
  });

  it("treats a submission SLO exactly at target as met", () => {
    const results = evaluateSlos(
      { submissions_reliability: [{ completed: 99, failed: 1, reconciled_stuck: 0, success_pct: 99 }] },
      ctx,
    );

    expect(results.find((r) => r.id === "S2")!.status).toBe("met");
  });
});

describe("apiAvailabilityFromMetrics", () => {
  it("computes the non-5xx share and ignores the /metrics route", () => {
    const text = [
      'http_request_duration_seconds_count{method="GET",route="/assignments",status_code="200"} 990',
      'http_request_duration_seconds_count{method="POST",route="/sandbox/execute",status_code="500"} 10',
      'http_request_duration_seconds_count{method="GET",route="/metrics",status_code="200"} 5000',
    ].join("\n");

    const r = apiAvailabilityFromMetrics(text);
    expect(r.requests).toBe(1000);
    expect(r.availabilityPct).toBeCloseTo(99, 3);
  });

  it("returns null when there is no traffic", () => {
    expect(apiAvailabilityFromMetrics("").availabilityPct).toBeNull();
  });
});

describe("windowToDays and errorBudgetMinutes", () => {
  it("converts Postgres-style windows", () => {
    expect(windowToDays("7 days")).toBe(7);
    expect(windowToDays("12 hours")).toBeCloseTo(0.5);
    expect(windowToDays("1 week")).toBe(7);
    expect(windowToDays("soon")).toBeNull();
  });

  it("gives the downtime budget for an availability target", () => {
    expect(errorBudgetMinutes(99.5, 30)).toBeCloseTo(216, 6);
  });
});

describe("rollup window and rollup-backed SLOs", () => {
  it("covers today and daysToKeep days before it, so the day leaving the window is rebuilt first", () => {
    const now = new Date(Date.UTC(2026, 10, 25, 10, 0, 0));
    const days = rollupDays(7, now);
    expect(days).toHaveLength(8);
    expect(days[0]).toBe("2026-11-25");
    expect(days[7]).toBe("2026-11-18");
  });

  it("uses the rollup for S1 and S4 when the window is longer than raw retention", () => {
    const sections = {
      rollup_select_latency: [{ selects: 400, under_1s_pct: 97.5, p95_bucket_ms: 1000 }],
      rollup_queue_wait: [{ jobs: 300, wait_p50_bucket_ms: 1000, wait_p95_bucket_ms: 2000 }],
      select_latency: [{ selects: 1, under_1s_pct: 0, p95_ms: 9999 }],
    };

    const results = evaluateSlos(sections, { useRollup: true, apiAvailabilityPct: null, apiSampleRequests: null });
    expect(results.find((r) => r.id === "S1")).toMatchObject({ actual: 97.5, sample: 400, status: "met" });
    expect(results.find((r) => r.id === "S4")).toMatchObject({ actual: 2, sample: 300, status: "met" });
  });
});

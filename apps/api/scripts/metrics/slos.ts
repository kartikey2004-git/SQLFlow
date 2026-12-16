
export type Row = Record<string, unknown>;
export type SectionResults = Record<string, Row[] | undefined>;

export type SloStatus = "met" | "breached" | "no_data";

export interface SloResult {
  id: string;
  title: string;
  target: string;
  actual: number | null;
  sample: number | null;
  status: SloStatus;
  note: string;
}

export interface SloContext {
  useRollup: boolean;
  apiAvailabilityPct: number | null;
  apiSampleRequests: number | null;
}

interface SloDef {
  id: string;
  title: string;
  target: string;
  evaluate: (sections: SectionResults, ctx: SloContext) => { actual: number | null; sample: number | null; note: string };
  meets: (actual: number) => boolean;
  minSample: number;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);

  return Number.isFinite(n) ? n : null;
};

const first = (rows: Row[] | undefined): Row | undefined => rows?.[0];

export const SLOS: SloDef[] = [
  {
    id: "S1",
    title: "SELECT execution under 1 s",
    target: "≥ 95% of SELECT executions finish in under 1 s (timeouts count as misses)",
    minSample: 50,
    meets: (a) => a >= 95,
    evaluate: (s, ctx) => {
      if (ctx.useRollup) {
        const r = first(s["rollup_select_latency"]);
        const p95 = num(r?.p95_bucket_ms);

        return {
          actual: num(r?.under_1s_pct),
          sample: num(r?.selects),
          note: `from daily rollup; p95 ≤ ${p95 ?? "n/a"} ms (bucket bound)`,
        };
      }

      const r = first(s["select_latency"]);

      return {
        actual: num(r?.under_1s_pct),
        sample: num(r?.selects),
        note: `p95 ${num(r?.p95_ms)?.toFixed(0) ?? "n/a"} ms`,
      };
    },
  },
  {
    id: "S2",
    title: "Grading success",
    target: "≥ 99% of finished submissions complete (not failed)",
    minSample: 100,
    meets: (a) => a >= 99,
    evaluate: (s) => {
      const r = first(s["submissions_reliability"]);
      const completed = num(r?.completed) ?? 0;
      const failed = num(r?.failed) ?? 0;

      return {
        actual: num(r?.success_pct),
        sample: completed + failed,
        note: `${failed} failed, of which ${num(r?.reconciled_stuck) ?? 0} reconciled from stuck evaluating`,
      };
    },
  },
  {
    id: "S3",
    title: "API availability",
    target: "≥ 99.5% of API requests return a non-5xx response",
    minSample: 200,
    meets: (a) => a >= 99.5,
    evaluate: (_s, ctx) => ({
      actual: ctx.apiAvailabilityPct,
      sample: ctx.apiSampleRequests,
      note: "counted from the API /metrics counters since the process started; use the uptime check for the official number",
    }),
  },
  {
    id: "S4",
    title: "Queue wait (proposed)",
    target: "p95 wait for execute_query jobs ≤ 2 s",
    minSample: 50,
    meets: (a) => a <= 2,
    evaluate: (s, ctx) => {
      if (ctx.useRollup) {
        const r = first(s["rollup_queue_wait"]);
        const p95 = num(r?.wait_p95_bucket_ms);

        return {
          actual: p95 === null ? null : p95 / 1000,
          sample: num(r?.jobs),
          note: "from daily rollup; p95 is a bucket upper bound",
        };
      }

      const r = (s["queue_wait"] ?? []).find((row) => row.job_type === "execute_query");

      return {
        actual: num(r?.wait_p95_s),
        sample: num(r?.jobs),
        note: `p50 ${num(r?.wait_p50_s) ?? "n/a"} s`,
      };
    },
  },
];

export function evaluateSlos(sections: SectionResults, ctx: SloContext): SloResult[] {
  return SLOS.map((def) => {
    const { actual, sample, note } = def.evaluate(sections, ctx);
    let status: SloStatus;

    if (actual === null || sample === null || sample < def.minSample) {
      status = "no_data";
    } else {
      status = def.meets(actual) ? "met" : "breached";
    }

    return {
      id: def.id,
      title: def.title,
      target: def.target,
      actual,
      sample,
      status,
      note: status === "no_data" ? `insufficient data (need ≥ ${def.minSample} samples)` : note,
    };
  });
}

export function errorBudgetMinutes(targetPct: number, windowDays: number): number {
  return (100 - targetPct) / 100 * windowDays * 24 * 60;
}

export function windowToDays(window: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(second|minute|hour|day|week|month)s?\s*$/i.exec(window);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2]!.toLowerCase();
  const perDay: Record<string, number> = { second: 1 / 86400, minute: 1 / 1440, hour: 1 / 24, day: 1, week: 7, month: 30 };

  return n * perDay[unit]!;
}

export function apiAvailabilityFromMetrics(text: string): { availabilityPct: number | null; requests: number } {
  let total = 0;
  let serverErrors = 0;
  const line = /^http_request_duration_seconds_count\{([^}]*)\}\s+([0-9.eE+-]+)\s*$/gm;

  for (const m of text.matchAll(line)) {
    const labels = m[1]!;
    if (/route="\/metrics"/.test(labels)) continue;
    const count = Number(m[2]);
    const status = /status_code="(\d+)"/.exec(labels)?.[1];
    total += count;
    if (status && status.startsWith("5")) serverErrors += count;
  }

  if (total === 0) return { availabilityPct: null, requests: 0 };

  return { availabilityPct: Math.round((1 - serverErrors / total) * 100000) / 1000, requests: total };
}


import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";
import { SANDBOX_JOB_CONCURRENCY } from "../../src/queue/concurrency";
import { parseSections, paramValues, type MetricSection, type ParamName } from "./sections";
import {
  apiAvailabilityFromMetrics,
  errorBudgetMinutes,
  evaluateSlos,
  windowToDays,
  type Row,
  type SectionResults,
  type SloResult,
} from "./slos";

const { Client } = pg;
pg.types.setTypeParser(1082, (value: string) => value);

const DEFAULT_WINDOW = "7 days";
const RETENTION_DAYS = 7;

interface Options {
  window: string;
  apiUrl: string | null;
  jsonOut: string | null;
  strict: boolean;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { window: DEFAULT_WINDOW, apiUrl: null, jsonOut: null, strict: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--window") opts.window = requireValue(argv, ++i, arg);
    else if (arg === "--api-url") opts.apiUrl = requireValue(argv, ++i, arg).replace(/\/$/, "");
    else if (arg === "--json") opts.jsonOut = requireValue(argv, ++i, arg);
    else if (arg === "--strict") opts.strict = true;
    else throw new Error(`unknown argument ${arg}`);
  }

  return opts;
}

function requireValue(argv: string[], i: number, flag: string): string {
  const v = argv[i];
  if (!v) throw new Error(`${flag} needs a value`);

  return v;
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive number, got "${raw}"`);

  return n;
}

async function runSection(client: pg.Client, section: MetricSection, values: Record<ParamName, unknown>): Promise<Row[]> {
  const params = paramValues(section, values);
  const result = await client.query(section.sql, params);

  return result.rows.map((row) => normalize(row));
}

function normalize(row: Row): Row {
  const out: Row = {};

  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  }

  return out;
}

async function probeApi(apiUrl: string): Promise<{ availabilityPct: number | null; requests: number; healthOk: boolean | null; error?: string }> {
  const token = process.env.METRICS_TOKEN;

  try {
    const [metrics, health] = await Promise.all([
      fetch(`${apiUrl}/metrics`, { headers: token ? { "x-metrics-token": token } : {}, signal: AbortSignal.timeout(10_000) }),
      fetch(`${apiUrl}/health`, { signal: AbortSignal.timeout(10_000) }),
    ]);

    if (!metrics.ok) return { availabilityPct: null, requests: 0, healthOk: health.ok, error: `/metrics returned ${metrics.status}` };
    const parsed = apiAvailabilityFromMetrics(await metrics.text());

    return { ...parsed, healthOk: health.ok };
  } catch (err) {
    return { availabilityPct: null, requests: 0, healthOk: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function markdownTable(rows: Row[]): string {
  if (rows.length === 0) return "_no rows_";
  const cols = Object.keys(rows[0]!);
  const fmt = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "number" ? String(Math.round(v * 1000) / 1000) : String(v));
  const lines = [
    `| ${cols.join(" | ")} |`,
    `| ${cols.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${cols.map((c) => fmt(r[c]).replace(/\|/g, "\\|")).join(" | ")} |`),
  ];

  return lines.join("\n");
}

function sloTable(results: SloResult[]): string {
  const icon: Record<string, string> = { met: "met", breached: "**BREACHED**", no_data: "no data" };

  return [
    "| SLO | Target | Observed | Samples | Status | Note |",
    "| --- | --- | --- | --- | --- | --- |",
    ...results.map(
      (r) =>
        `| ${r.id} ${r.title} | ${r.target} | ${r.actual === null ? "n/a" : r.actual} | ${r.sample ?? "n/a"} | ${icon[r.status]} | ${r.note} |`,
    ),
  ].join("\n");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const windowDays = windowToDays(opts.window);
  if (windowDays === null) throw new Error(`cannot parse --window "${opts.window}" (use e.g. "7 days")`);
  const warnings: string[] = [];

  if (windowDays > RETENTION_DAYS) {
    warnings.push(
      `window "${opts.window}" is longer than the ${RETENTION_DAYS}-day raw retention. S1 and S4 read the daily rollup for this window. Product and funnel sections still use raw data and cover only the last ${RETENTION_DAYS} days.`,
    );
  }

  const values: Record<ParamName, unknown> = {
    window: opts.window,
    capacity: SANDBOX_JOB_CONCURRENCY,
    cap_bytes: envNumber("SANDBOX_MAX_DB_BYTES", 200 * 1024 * 1024),
  };

  const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "queries.sql"), "utf8");
  const sections = parseSections(sql);

  const appUrl = process.env.POSTGRES_URL;
  if (!appUrl) throw new Error("POSTGRES_URL is required");
  const sandboxUrl = process.env.SANDBOX_ADMIN_DATABASE_URL;

  const app = new Client({ connectionString: appUrl });
  const sandbox = sandboxUrl ? new Client({ connectionString: sandboxUrl }) : null;
  await app.connect();
  if (sandbox) await sandbox.connect();

  const results: SectionResults = {};
  const errors: Record<string, string> = {};

  try {
    for (const section of sections) {
      const client = section.target === "sandbox" ? sandbox : app;

      if (!client) {
        errors[section.name] = "skipped: SANDBOX_ADMIN_DATABASE_URL is not set";
        continue;
      }

      try {
        results[section.name] = await runSection(client, section, values);
      } catch (err) {
        errors[section.name] = err instanceof Error ? err.message : String(err);
      }
    }
  } finally {
    await app.end();
    await sandbox?.end();
  }

  const api = opts.apiUrl ? await probeApi(opts.apiUrl) : null;
  if (api?.error) warnings.push(`API probe: ${api.error}`);
  if (api?.healthOk === false) warnings.push("API /health is not OK right now");

  const useRollup = windowDays > RETENTION_DAYS;

  if (useRollup) {
    const coverage = Number((results["rollup_coverage"]?.[0] as Row | undefined)?.days_with_data ?? 0);

    if (coverage < Math.floor(windowDays)) {
      warnings.push(`the daily rollup has ${coverage} day(s) of history for a ${opts.window} window. S1 and S4 use only those days. Run the cleanup job daily to fill it.`);
    }
  }

  const slos = evaluateSlos(results, {
    useRollup,
    apiAvailabilityPct: api?.availabilityPct ?? null,
    apiSampleRequests: api?.requests ?? null,
  });

  const generatedAt = new Date().toISOString();
  const out: string[] = [];
  out.push(`# SqlFlow metrics report`);
  out.push(``);
  out.push(`Generated ${generatedAt}. Window: ${opts.window}. Sandbox job concurrency limit: ${values.capacity} jobs.`);

  if (warnings.length) {
    out.push(``);
    for (const w of warnings) out.push(`> Warning: ${w}`);
  }

  out.push(``);
  out.push(`## SLOs`);
  out.push(``);
  out.push(sloTable(slos));

  if (api?.availabilityPct !== null && api?.availabilityPct !== undefined) {
    const budget = errorBudgetMinutes(99.5, windowDays ?? 30);
    out.push(``);
    out.push(`Error budget at 99.5% over ${opts.window}: ${budget.toFixed(1)} min of full-outage equivalent (5xx share x time).`);
  }

  for (const section of sections) {
    out.push(``);
    out.push(`## ${section.name}`);
    out.push(``);

    if (errors[section.name]) {
      out.push(`Error: ${errors[section.name]}`);
    } else {
      out.push(markdownTable(results[section.name] ?? []));
    }
  }

  console.log(out.join("\n"));

  if (opts.jsonOut) {
    writeFileSync(opts.jsonOut, JSON.stringify({ generatedAt, window: opts.window, slos, sections: results, errors, api, warnings }, null, 2));
    console.error(`wrote ${opts.jsonOut}`);
  }

  const breached = slos.filter((s) => s.status === "breached");

  if (opts.strict && breached.length > 0) {
    console.error(`SLO breach: ${breached.map((s) => s.id).join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

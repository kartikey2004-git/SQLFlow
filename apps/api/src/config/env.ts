import { z } from "zod";

const isProd = () => process.env.NODE_ENV === "production";

const fail = (label: string, error: z.ZodError): never => {
  const lines = error.issues.map((i) => `  - ${i.path.join(".") || "(env)"}: ${i.message}`);

  throw new Error(`Invalid ${label} environment configuration:\n${lines.join("\n")}\n(see .env.example)`);
};

const required = (name: string) => z.string({ error: `${name} is required` }).min(1, `${name} is required`);

const prodMin = (name: string, min: number) =>
  required(name).refine((v) => !isProd() || v.length >= min, {
    message: `${name} must be at least ${min} characters in production`,
  });

const origins = (v: string): string[] =>
  v.split(",").map((o) => o.trim()).filter(Boolean);

export const parseCorsOrigins = (raw: string | undefined): string[] => origins(raw ?? "");

const apiSchema = () =>
  z.object({
    POSTGRES_URL: required("POSTGRES_URL"),
    DATABASE_URL: required("DATABASE_URL"),
    BETTER_AUTH_SECRET: prodMin("BETTER_AUTH_SECRET", 32),
    BETTER_AUTH_URL: required("BETTER_AUTH_URL"),
    CORS_ORIGIN: required("CORS_ORIGIN").refine((v) => origins(v).length > 0, "CORS_ORIGIN must list at least one origin"),
    CLEANUP_TOKEN: prodMin("CLEANUP_TOKEN", 24),
    SANDBOX_BACKEND: z.enum(["local", "vercel"]).default("local").refine(
      (value) => !isProd() || value === "vercel",
      "Production requires SANDBOX_BACKEND=vercel",
    ),
    SANDBOX_POSTGRES_IMAGE: z.string().optional().refine(
      (value) => !isProd() || Boolean(value),
      "SANDBOX_POSTGRES_IMAGE is required in production",
    ),
    SANDBOX_ROLE_SECRET: z.string().optional().refine(
      (value) => !isProd() || Boolean(value && value.length >= 24),
      "SANDBOX_ROLE_SECRET must be at least 24 characters in production",
    ),
    UPSTASH_REDIS_REST_URL: z.string().optional().refine(
      (value) => !isProd() || Boolean(value),
      "UPSTASH_REDIS_REST_URL is required in production",
    ),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional().refine(
      (value) => !isProd() || Boolean(value),
      "UPSTASH_REDIS_REST_TOKEN is required in production",
    ),
    INNGEST_EVENT_KEY: z.string().optional().refine(
      (value) => !isProd() || Boolean(value),
      "INNGEST_EVENT_KEY is required in production",
    ),
    INNGEST_SIGNING_KEY: z.string().optional().refine(
      (value) => !isProd() || Boolean(value),
      "INNGEST_SIGNING_KEY is required in production",
    ),
    INNGEST_BROWSER_URL: z.url().optional(),
    PORT: z.coerce.number().int().positive().default(5000),
    METRICS_TOKEN: z.string().optional(),
    COOKIE_DOMAIN: z.string().optional(),
  });

export type ApiEnv = z.infer<ReturnType<typeof apiSchema>>;

export const loadApiEnv = (): ApiEnv => {
  const r = apiSchema().safeParse(process.env);

  return r.success ? r.data : fail("API", r.error);
};

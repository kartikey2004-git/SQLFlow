import { PostHog } from "posthog-node";

const token = process.env.POSTHOG_PROJECT_TOKEN;
const client = token
  ? new PostHog(token, {
      host: process.env.POSTHOG_HOST ?? "https://us.i.posthog.com",
      enableExceptionAutocapture: false,
    })
  : null;

/**
 * Send only a sanitized exception type and fixed message. SQL text, database
 * errors, request bodies, credentials, and hidden grading data stay local.
 */
export async function trackServerError(error: unknown, operation: string): Promise<void> {
  if (!client) return;
  const safe = new Error("Internal service error");
  safe.name = error instanceof Error ? error.name : "UnknownError";
  await client.captureExceptionImmediate(safe, {
    distinctId: "sqlflow-server",
    properties: { operation },
  });
}

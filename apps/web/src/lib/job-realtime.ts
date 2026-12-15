import { realtime, staticSchema } from "inngest";
import type { JobStatus } from "@sql-learn/types";
import { apiRequest } from "@/services/http";

export const jobChannel = realtime.channel({
  name: ({ jobId }: { jobId: string }) => `job:${jobId}`,
  topics: { status: { schema: staticSchema<{ jobId: string; state: string; output: unknown }>() } },
});

export const jobToken = (jobId: string) =>
  apiRequest<{ key: string; apiBaseUrl: string }>(`/sandbox/jobs/${jobId}/realtime-token`);

export const asJobStatus = (value: unknown): JobStatus | null => {
  if (!value || typeof value !== "object") return null;
  const status = value as Partial<JobStatus>;

  return typeof status.jobId === "string" && typeof status.state === "string" ? status as JobStatus : null;
};

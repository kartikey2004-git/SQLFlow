import type { QueryResult, GradingResult, JobStatus, SandboxProvisionResult } from "@sql-learn/types";

import { API_URL } from "@/lib/config";
import { apiRequest as request } from "./http";

const JOB_DEADLINE_MS = 60_000;
const TERMINAL_STATES = new Set(["completed", "cancelled", "failed"]);

const submitJob = (path: string, assignmentId: number, query: string, signal?: AbortSignal): Promise<{ jobId: string }> =>
  request(path, { method: "POST", body: JSON.stringify({ assignmentId, query }), signal });

const abortError = () => new Error("Request cancelled");

const waitForJob = (
  jobId: string,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<JobStatus> => {
  if (typeof EventSource === "undefined") {
    return pollForJob(jobId, onStatus, signal);
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const source = new EventSource(`${API_URL}/sandbox/jobs/${jobId}/stream`, { withCredentials: true });
    let settled = false;

    const cleanup = () => {
      clearTimeout(deadline);
      signal?.removeEventListener("abort", onAbort);
      source.close();
    };

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const fallbackToPolling = () =>
      finish(() => pollForJob(jobId, onStatus, signal).then(resolve, reject));

    const onAbort = () => finish(() => reject(abortError()));
    signal?.addEventListener("abort", onAbort);

    const deadline = setTimeout(fallbackToPolling, JOB_DEADLINE_MS);

    source.addEventListener("status", (event) => {
      let status: JobStatus;
      try {
        status = JSON.parse((event as MessageEvent).data);
      } catch {
        fallbackToPolling();
        return;
      }
      onStatus?.(status);
      if (TERMINAL_STATES.has(status.state)) {
        finish(() => resolve(status));
      }
    });

    source.addEventListener("error", fallbackToPolling);
  });
};

const pollForJob = async (
  jobId: string,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<JobStatus> => {
  let delay = 500;
  for (let i = 0; i < 120; i++) {
    if (signal?.aborted) throw abortError();
    const status = await request<JobStatus>(`/sandbox/jobs/${jobId}`, { signal });
    onStatus?.(status);
    if (TERMINAL_STATES.has(status.state)) return status;
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 1.2, 2000);
  }
  throw new Error("This is taking longer than expected. The job may still be running; check back shortly.");
};

const jobResult = <T>(status: JobStatus): T => {
  if (status.output?.error) {
    throw new Error(status.output.error.message);
  }
  if (status.state !== "completed") {
    throw new Error(`Job did not complete (state: ${status.state})`);
  }
  return status.output?.result as T;
};

const provision = async (
  path: string,
  assignmentId: number,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<SandboxProvisionResult> => {
  const { jobId } = await request<{ jobId: string }>(path, {
    method: "POST",
    body: JSON.stringify({ assignmentId }),
    signal,
  });
  const status = await waitForJob(jobId, onStatus, signal);
  return jobResult<SandboxProvisionResult>(status);
};

export const initSandbox = (
  assignmentId: number,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<SandboxProvisionResult> => provision("/sandbox/init", assignmentId, onStatus, signal);

export const resetSandbox = (
  assignmentId: number,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<SandboxProvisionResult> => provision("/sandbox/reset", assignmentId, onStatus, signal);

export const executeQuery = async (
  assignmentId: number,
  query: string,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<QueryResult> => {
  const { jobId } = await submitJob("/sandbox/execute", assignmentId, query, signal);
  const status = await waitForJob(jobId, onStatus, signal);
  return jobResult<QueryResult>(status);
};

export const gradeSubmission = async (
  assignmentId: number,
  query: string,
  onStatus?: (status: JobStatus) => void,
  signal?: AbortSignal,
): Promise<GradingResult> => {
  const { jobId } = await submitJob("/sandbox/grade", assignmentId, query, signal);
  const status = await waitForJob(jobId, onStatus, signal);
  return jobResult<GradingResult>(status);
};

export type { QueryResult, GradingResult, JobStatus, SandboxProvisionResult };

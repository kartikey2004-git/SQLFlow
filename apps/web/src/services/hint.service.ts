import type { HintResponse } from "@sql-learn/types";

import { apiRequest, ApiRequestError } from "./http";
import { waitForJobResult } from "./sandbox.service";

export class HintNotConfiguredError extends Error {}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  try {
    return await apiRequest<T>(path, init);
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 501) {
      throw new HintNotConfiguredError(
        err.message || "AI hints are not configured on this server",
      );
    }

    throw err;
  }
};

export const getHint = async (
  assignmentId: number,
  userQuery: string,
): Promise<HintResponse> => {
  const { jobId } = await request<{ jobId: string }>("/hints", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ assignmentId, userQuery }),
  });

  return waitForJobResult<HintResponse>(jobId);
};

export interface HintHistoryEntry {
  hintLevel: number;
  hintText: string;
  conceptTag: string | null;
  createdAt: string;
}

export const getHintHistory = (
  assignmentId?: number,
): Promise<HintHistoryEntry[]> =>
  request(
    assignmentId
      ? `/hints/history?assignmentId=${assignmentId}`
      : "/hints/history",
  );

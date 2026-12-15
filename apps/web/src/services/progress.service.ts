import type { ProgressData } from "@sql-learn/types";

import { apiRequest as request } from "./http";

export const getProgress = (assignmentId: number): Promise<ProgressData> =>
  request(`/progress/${assignmentId}`);

export const updateProgress = (
  assignmentId: number,
  updates: { lastQuery?: string; incrementAttempt?: boolean },
): Promise<ProgressData> =>
  request(`/progress/${assignmentId}`, { method: "PUT", body: JSON.stringify(updates) });

export const getAllProgress = (): Promise<
  Array<{ assignmentId: number; assignmentTitle: string; progress: ProgressData }>
> => request("/progress/all");

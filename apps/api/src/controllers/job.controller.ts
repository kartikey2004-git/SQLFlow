import type { Request, Response } from "express";
import { getClientSubscriptionToken } from "inngest/react";
import { ApiResponse } from "../utils/ApiResponse";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";
import { JobService } from "../services/sandbox/job.service";
import { inngest } from "../workflows/client";
import { jobChannel } from "../workflows/channel";

const paramJobId = (req: Request): string | undefined =>
  Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;

const ownedJob = async (req: Request) => {
  const jobId = paramJobId(req);

  if (
    !jobId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      jobId,
    )
  ) {
    throw new ApiError(400, "Valid jobId is required");
  }

  const status = await JobService.getStatus(jobId, req.user!.id);
  if (!status) throw new ApiError(404, "Job not found");

  return status;
};

export class JobController {
  getJobStatus = asyncHandler(async (req: Request, res: Response) => {
    res
      .status(200)
      .json(new ApiResponse(200, await ownedJob(req), "Job status fetched"));
  });

  getRealtimeToken = asyncHandler(async (req: Request, res: Response) => {
    const status = await ownedJob(req);
    const token = await getClientSubscriptionToken(inngest, {
      channel: jobChannel({ jobId: status.jobId }),
      topics: ["status"],
    });

    const browserUrl = process.env.INNGEST_BROWSER_URL;
    const clientToken = browserUrl ? { ...token, apiBaseUrl: browserUrl } : token;

    res.status(200).json(new ApiResponse(200, clientToken, "Realtime token created"));
  });
}

export const jobController = new JobController();

import type { Request, Response } from "express";
import { ApiResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";
import { HintService } from "../services/hints/hint.service";
import { HintProvider } from "../services/ai/hint.provider";
import { JobService } from "../services/sandbox/job.service";
import { ApiError } from "../utils/ApiError";
import type { HintRequest } from "@sql-learn/validation";

export class HintController {
  getHint = asyncHandler(async (req: Request, res: Response) => {
    const { assignmentId, userQuery } = req.body as HintRequest;

    if (!HintProvider.isConfigured())
      throw new ApiError(501, "AI hints are not configured on this server");
    const jobId = await JobService.submit(
      {
        type: "generate_hint",
        userId: req.user!.id,
        assignmentId,
        query: userQuery,
      },
      req.header("Idempotency-Key") ?? undefined,
    );

    res
      .status(202)
      .json(new ApiResponse(202, { jobId }, "Hint generation queued"));
  });

  getHintHistory = asyncHandler(async (req: Request, res: Response) => {
    const assignmentId = req.query.assignmentId
      ? Number(req.query.assignmentId)
      : undefined;

    const hintHistory = await HintService.getHintHistory(
      req.user!.id,
      assignmentId,
    );

    res
      .status(200)
      .json(
        new ApiResponse(200, hintHistory, "Hint history fetched successfully"),
      );
  });
}

export const hintController = new HintController();

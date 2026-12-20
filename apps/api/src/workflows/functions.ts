import type { SandboxJobPayload, SandboxJobOutput } from "../queue/types";
import { SANDBOX_JOB_CONCURRENCY } from "../queue/concurrency";
import { JobService } from "../services/sandbox/job.service";
import {
  ExecutionService,
  ExecutionServiceError,
} from "../services/sandbox/execution.service";
import { GradingService } from "../services/grading/grading.service";
import { SandboxService } from "../services/sandbox/sandbox.service";
import { MaintenanceService } from "../services/sandbox/maintenance.service";
import { HintService } from "../services/hints/hint.service";
import { AttemptRepository } from "../repositories/attempt.repository";
import { ApiError } from "../utils/ApiError";
import { trackServerError } from "../utils/errorTracking";
import { inngest } from "./client";
import { jobChannel } from "./channel";

async function perform(
  payload: SandboxJobPayload,
  jobId: string,
): Promise<SandboxJobOutput> {
  const { type, userId, assignmentId, query } = payload;

  try {
    switch (type) {
      case "execute_query":
        return {
          result: await ExecutionService.executeQuery(
            userId,
            assignmentId,
            query,
            jobId,
          ),
        };
      case "evaluate_submission":
        return {
          result: await GradingService.gradeSubmission(
            userId,
            assignmentId,
            query,
            jobId,
          ),
        };

      case "init_sandbox": {
        const { created } = await SandboxService.initSandbox(
          userId,
          assignmentId,
        );

        return { result: { sandboxReady: true, created } };
      }

      case "reset_sandbox": {
        const { created } = await SandboxService.resetSandbox(
          userId,
          assignmentId,
        );

        return { result: { sandboxReady: true, created } };
      }

      case "generate_hint": {
        const attempt = await AttemptRepository.findByUserAndAssignment(
          userId,
          assignmentId,
        );

        return {
          result: await HintService.getHint(
            userId,
            assignmentId,
            query,
            attempt?.id ?? null,
          ),
        };
      }
    }
  } catch (error) {
    if (error instanceof ExecutionServiceError) {
      return {
        error: {
          type: error.type,
          message: error.message,
          statusCode: error.type === "SANDBOX_NOT_FOUND" ? 404 : 413,
        },
      };
    }

    if (error instanceof ApiError) {
      return {
        error: {
          type: "API_ERROR",
          message: error.message,
          statusCode: error.statusCode,
        },
      };
    }

    // Free-tier quotas (sandbox creation, rate allocation) surface as 402/429 from the sandbox API.
    const sandboxStatus = (error as { response?: { status?: number } } | null)?.response?.status;

    if (sandboxStatus === 402 || sandboxStatus === 429) {
      await trackServerError(error, `workflow:${type}:capacity`).catch(() => {});

      return {
        error: {
          type: "SANDBOX_CAPACITY",
          message: "Sandboxes are at capacity right now. Please try again in a few minutes.",
          statusCode: 503,
        },
      };
    }

    await trackServerError(error, `workflow:${type}`).catch(() => {});

    return {
      error: {
        type: "INTERNAL_ERROR",
        message: "Job failed. Reset the sandbox before retrying.",
        statusCode: 500,
      },
    };
  }
}

function workflow(
  id: string,
  eventName: string,
  expectedType: SandboxJobPayload["type"],
) {
  return inngest.createFunction(
    {
      id,
      triggers: [{ event: eventName }],
      retries: 0,
      concurrency: [
        { limit: SANDBOX_JOB_CONCURRENCY, scope: "env", key: '"sqlflow-sandbox-global"' },
        { limit: 1, scope: "env", key: "event.data.lockKey" },
      ],
    },
    async ({ event, step }) => {
      const jobId = String(event.data.jobId ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return;
      const payload = await step.run("claim-job", () =>
        JobService.claim(jobId, expectedType),
      );

      if (!payload) return;
      const active = await JobService.getStatus(jobId);
      if (active)
        await step.realtime.publish(
          "publish-active-status",
          jobChannel({ jobId }).status,
          active,
        );
      const result = await step.run("run-job-once", async () => {
        // step.run() returns a JSON-serialized type; cast back so it compiles under any strictness.
        const output = await perform(payload as SandboxJobPayload, jobId);
        await JobService.finish(jobId, output);

        return output;
      });

      const status = await JobService.getStatus(jobId);
      if (status)
        await step.realtime.publish(
          "publish-final-status",
          jobChannel({ jobId }).status,
          status,
        );

      return result;
    },
  );
}

export const initSandbox = workflow(
  "sandbox-init",
  "sandbox/init.requested",
  "init_sandbox",
);
export const executeQuery = workflow(
  "sandbox-execute",
  "sandbox/execute.requested",
  "execute_query",
);
export const resetSandbox = workflow(
  "sandbox-reset",
  "sandbox/reset.requested",
  "reset_sandbox",
);
export const gradeSubmission = workflow(
  "sandbox-grade",
  "sandbox/grade.requested",
  "evaluate_submission",
);
export const generateHint = workflow(
  "hints-generate",
  "hints/generate.requested",
  "generate_hint",
);

export const reconcileJobs = inngest.createFunction(
  { id: "reconcile-jobs", triggers: [{ cron: "0 * * * *" }] },
  async ({ step }) => {
    const published = await step.run("publish-outbox", () =>
      JobService.publishPending(),
    );

    const failed = await step.run("fail-interrupted", () =>
      JobService.failStale(),
    );

    return { published, failed };
  },
);

export const cleanupSandboxes = inngest.createFunction(
  {
    id: "sandbox-cleanup",
    triggers: [{ event: "sandbox/cleanup.requested" }],
    retries: 1,
  },
  async ({ event, step }) =>
    step.run("cleanup", () =>
      MaintenanceService.run(Number(event.data.daysToKeep ?? 7)),
    ),
);

export const functions = [
  initSandbox,
  executeQuery,
  resetSandbox,
  gradeSubmission,
  generateHint,
  reconcileJobs,
  cleanupSandboxes,
];

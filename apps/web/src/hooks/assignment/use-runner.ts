import { useState } from "react";
import { useRealtime } from "inngest/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { JobStatus } from "@sql-learn/types";
import {
  executeQuery,
  gradeSubmission,
  resetSandbox,
} from "@/services/sandbox.service";
import { getHint, HintNotConfiguredError } from "@/services/hint.service";
import { asJobStatus, jobChannel, jobToken } from "@/lib/job-realtime";

export type JobPhase = "queued" | "running" | null;
export type ResultKind = "output" | "submission" | "hint";

const toPhase = (status: JobStatus): JobPhase =>
  status.state === "active" ? "running" : "queued";

interface RunnerOptions {
  assignmentId: number;
  userId: number | undefined;
  query: string;
  sandboxReady: boolean;
  getSignal: () => AbortSignal | undefined;
  recordAttempt: (updates: {
    lastQuery: string;
    incrementAttempt: boolean;
  }) => void;
  onSandboxReset: () => void;
  onReveal: (kind: ResultKind) => void;
}

export function useRunner({
  assignmentId,
  userId,
  query,
  sandboxReady,
  getSignal,
  recordAttempt,
  onSandboxReset,
  onReveal,
}: RunnerOptions) {
  const queryClient = useQueryClient();
  const [executePhase, setExecutePhase] = useState<JobPhase>(null);
  const [gradePhase, setGradePhase] = useState<JobPhase>(null);
  const [hintNotConfigured, setHintNotConfigured] = useState(false);
  const [executeJobId, setExecuteJobId] = useState<string | null>(null);
  const [gradeJobId, setGradeJobId] = useState<string | null>(null);
  const executeRealtime = useRealtime({
    channel: executeJobId ? jobChannel({ jobId: executeJobId }) : undefined,
    topics: ["status"],
    token: executeJobId ? () => jobToken(executeJobId) : undefined,
    enabled: !!executeJobId,
  });

  const gradeRealtime = useRealtime({
    channel: gradeJobId ? jobChannel({ jobId: gradeJobId }) : undefined,
    topics: ["status"],
    token: gradeJobId ? () => jobToken(gradeJobId) : undefined,
    enabled: !!gradeJobId,
  });

  const executeLiveStatus = asJobStatus(
    executeRealtime.messages.byTopic.status?.data,
  );

  const gradeLiveStatus = asJobStatus(
    gradeRealtime.messages.byTopic.status?.data,
  );

  const executeMutation = useMutation({
    mutationFn: (sql: string) =>
      executeQuery(
        assignmentId,
        sql,
        (s) => setExecutePhase(toPhase(s)),
        getSignal(),
        setExecuteJobId,
      ),
  });

  const gradeMutation = useMutation({
    mutationFn: (sql: string) =>
      gradeSubmission(
        assignmentId,
        sql,
        (s) => setGradePhase(toPhase(s)),
        getSignal(),
        setGradeJobId,
      ),
  });

  const resetMutation = useMutation({
    mutationFn: () => resetSandbox(assignmentId, undefined, getSignal()),
    onSuccess: () => {
      executeMutation.reset();
      gradeMutation.reset();
      onSandboxReset();
      queryClient.invalidateQueries({
        queryKey: ["progress", userId, assignmentId],
      });
    },
  });

  const hintMutation = useMutation({
    mutationFn: (sql: string) => getHint(assignmentId, sql),
  });

  const busy =
    !sandboxReady ||
    resetMutation.isPending ||
    executeMutation.isPending ||
    gradeMutation.isPending;

  const run = () => {
    if (!query.trim() || busy) return;
    resetMutation.reset();
    onReveal("output");
    setExecutePhase("queued");
    executeMutation.mutate(query, {
      // Running is practice, not grading: save the draft but do not count an attempt.
      onSuccess: () =>
        recordAttempt({ lastQuery: query, incrementAttempt: false }),
      onSettled: () => {
        setExecutePhase(null);
        setExecuteJobId(null);
      },
    });
  };

  const submit = () => {
    if (!query.trim() || busy) return;
    resetMutation.reset();
    onReveal("submission");
    setGradePhase("queued");
    gradeMutation.mutate(query, {
      onSuccess: (result) => {
        recordAttempt({ lastQuery: query, incrementAttempt: true });
        if (result.passed)
          queryClient.invalidateQueries({
            queryKey: ["progress", userId, assignmentId],
          });
      },
      onSettled: () => {
        setGradePhase(null);
        setGradeJobId(null);
      },
    });
  };

  const requestHint = () => {
    if (!query.trim()) return;
    setHintNotConfigured(false);
    onReveal("hint");
    hintMutation.mutate(query, {
      onError: (err) => {
        if (err instanceof HintNotConfiguredError) setHintNotConfigured(true);
      },
    });
  };

  return {
    busy,
    executeMutation,
    gradeMutation,
    resetMutation,
    hintMutation,
    executePhase:
      executeLiveStatus?.state === "active" ? "running" : executePhase,
    gradePhase: gradeLiveStatus?.state === "active" ? "running" : gradePhase,
    hintNotConfigured,
    run,
    submit,
    requestHint,
  };
}

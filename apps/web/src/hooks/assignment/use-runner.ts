import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { JobStatus } from "@sql-learn/types";
import { executeQuery, gradeSubmission, resetSandbox } from "@/services/sandbox.service";
import { getHint, HintNotConfiguredError } from "@/services/hint.service";

export type JobPhase = "queued" | "running" | null;
export type ResultKind = "output" | "submission" | "hint";

const toPhase = (status: JobStatus): JobPhase => (status.state === "active" ? "running" : "queued");

interface RunnerOptions {
  assignmentId: number;
  userId: number | undefined;
  query: string;
  sandboxReady: boolean;
  getSignal: () => AbortSignal | undefined;
  recordAttempt: (updates: { lastQuery: string; incrementAttempt: boolean }) => void;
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

  const executeMutation = useMutation({
    mutationFn: (sql: string) => executeQuery(assignmentId, sql, (s) => setExecutePhase(toPhase(s)), getSignal()),
  });

  const gradeMutation = useMutation({
    mutationFn: (sql: string) => gradeSubmission(assignmentId, sql, (s) => setGradePhase(toPhase(s)), getSignal()),
  });

  const resetMutation = useMutation({
    mutationFn: () => resetSandbox(assignmentId, undefined, getSignal()),
    onSuccess: () => {
      executeMutation.reset();
      gradeMutation.reset();
      onSandboxReset();
      queryClient.invalidateQueries({ queryKey: ["progress", userId, assignmentId] });
    },
  });

  const hintMutation = useMutation({
    mutationFn: (sql: string) => getHint(assignmentId, sql),
  });

  const busy =
    !sandboxReady || resetMutation.isPending || executeMutation.isPending || gradeMutation.isPending;

  const run = () => {
    if (!query.trim() || busy) return;
    resetMutation.reset();
    onReveal("output");
    setExecutePhase("queued");
    executeMutation.mutate(query, {
      onSuccess: () => recordAttempt({ lastQuery: query, incrementAttempt: true }),
      onSettled: () => setExecutePhase(null),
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
        if (result.passed) queryClient.invalidateQueries({ queryKey: ["progress", userId, assignmentId] });
      },
      onSettled: () => setGradePhase(null),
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
    executePhase,
    gradePhase,
    hintNotConfigured,
    run,
    submit,
    requestHint,
  };
}

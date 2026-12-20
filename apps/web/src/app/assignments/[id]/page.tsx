"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, LayoutList, Lightbulb, Loader2, Play, Send, X } from "lucide-react";
import type { AssignmentDetail, Difficulty } from "@sql-learn/types";
import { fetchAssignmentById, fetchAssignments } from "@/services/assignment.service";
import { HintNotConfiguredError } from "@/services/hint.service";
import { useAbortSignal } from "@/hooks/assignment/use-abort-signal";
import { useDraftAutosave } from "@/hooks/assignment/use-draft-autosave";
import { useProgress } from "@/hooks/assignment/use-progress";
import { useRunner, type JobPhase } from "@/hooks/assignment/use-runner";
import { useSandbox } from "@/hooks/assignment/use-sandbox";
import { useAuth } from "@/context/AuthContext";
import { StatementResults } from "@/components/assignments/statement-results";
import { GradingFeedback } from "@/components/assignments/grading-feedback";
import { ProblemPanel, SchemaPanel, TestsPanel } from "@/components/assignments/problem-panels";
import { ResetSandboxButton } from "@/components/assignments/reset-sandbox-button";
import { AssignmentWorkspaceSkeleton, EditorSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { cn } from "@sql-learn/ui/lib/utils";
import { Button } from "@sql-learn/ui/components/button";
import { Alert, AlertTitle, AlertDescription } from "@sql-learn/ui/components/alert";

const SQLEditor = dynamic(() => import("@/components/editor/SQLEditor"), {
  ssr: false,
  loading: () => <EditorSkeleton />,
});

interface AssignmentPageProps {
  params: Promise<{ id: string }>;
}

type ResultTab = "output" | "submission" | "hint";
type MobileView = "problem" | "solve";

const difficultyStyles: Record<Difficulty, { label: string; className: string }> = {
  easy: { label: "Easy", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  medium: { label: "Medium", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  hard: { label: "Hard", className: "bg-red-50 text-red-700 ring-red-200" },
};

const sectionHeadingClass = "font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-neutral-500";
const panelClass = "border border-neutral-200 bg-white shadow-sm";

const jobPhaseLabel = (phase: JobPhase) => (phase === "running" ? "Running..." : "Queued...");

function TabBar<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { value: T; label: string; badge?: string }[];
  active: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex shrink-0 gap-1 border-b border-neutral-200 px-3">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={active === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600",
            active === tab.value
              ? "border-emerald-600 text-neutral-900"
              : "border-transparent text-neutral-500 hover:text-neutral-900",
          )}
        >
          {tab.label}
          {tab.badge && (
            <span className="bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-600">{tab.badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export default function AssignmentPage({ params }: AssignmentPageProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [assignmentId, setAssignmentId] = useState<number | null>(null);
  const [sqlQuery, setSqlQuery] = useState("");
  const [resultTab, setResultTab] = useState<ResultTab>("output");
  const [mobileView, setMobileView] = useState<MobileView>("problem");
  const [seededForAssignmentId, setSeededForAssignmentId] = useState<number | null>(null);

  const resultsRef = useRef<HTMLElement | null>(null);
  const getSignal = useAbortSignal();

  useEffect(() => {
    if (!authLoading && !user) {
      params.then(({ id }) => router.replace(`/login?next=/assignments/${id}`));
    }
  }, [authLoading, user, params, router]);

  useEffect(() => {
    params.then((resolved) => setAssignmentId(Number(resolved.id)));
  }, [params]);

  const userId = user?.id;
  const invalidId = assignmentId !== null && !Number.isInteger(assignmentId);

  const assignmentQuery = useQuery<AssignmentDetail, Error>({
    queryKey: ["assignment", assignmentId],
    queryFn: () => fetchAssignmentById(assignmentId!),
    enabled: assignmentId !== null && !invalidId,
    retry: (failureCount, error) => failureCount < 1 && !/not found/i.test(error.message),
  });

  const assignment = assignmentQuery.data ?? null;

  const listQuery = useQuery({
    queryKey: ["assignments"],
    queryFn: fetchAssignments,
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
  });

  const progressState = useProgress(assignment?.id, userId);

  if (progressState.data?.lastQuery && assignment && seededForAssignmentId !== assignment.id) {
    setSqlQuery(progressState.data.lastQuery);
    setSeededForAssignmentId(assignment.id);
  }

  const sandbox = useSandbox(assignment?.id, userId, getSignal);
  useDraftAutosave({ assignmentId: assignment?.id, userId, query: sqlQuery, save: progressState.save });

  const revealResults = (tab: ResultTab) => {
    setResultTab(tab);
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  const runner = useRunner({
    assignmentId: assignment?.id ?? 0,
    userId,
    query: sqlQuery,
    sandboxReady: sandbox.ready,
    getSignal,
    recordAttempt: progressState.save,
    onSandboxReset: sandbox.markReady,
    onReveal: revealResults,
  });

  const { busy, executeMutation, gradeMutation, resetMutation, hintMutation, executePhase, gradePhase, hintNotConfigured } = runner;
  const { reset: resetHint } = hintMutation;
  const sandboxLoading = sandbox.loading;
  const sandboxReady = sandbox.ready;
  const sandboxError = sandbox.error;

  const loading = assignmentId === null || assignmentQuery.isLoading;
  const pageError = invalidId ? null : (assignmentQuery.error?.message ?? null);

  if (authLoading || loading || !user) {
    return <AssignmentWorkspaceSkeleton />;
  }

  if (pageError || invalidId || !assignment) {
    return (
      <div className="min-h-screen bg-neutral-50 px-6 py-10">
        <div className="mx-auto max-w-3xl">
          <Link
            href="/assignments"
            className="mb-6 inline-flex items-center gap-1 text-sm text-neutral-500 transition-colors hover:text-neutral-900"
          >
            <ArrowLeft className="size-4" />
            Back to assignments
          </Link>
          {pageError ? (
            <Alert variant="destructive">
              <AlertDescription>{pageError}</AlertDescription>
            </Alert>
          ) : (
            <p className="text-sm text-neutral-500">Assignment not found.</p>
          )}
        </div>
      </div>
    );
  }

  const hint = hintMutation.data ?? null;
  const hintError =
    hintMutation.error && !(hintMutation.error instanceof HintNotConfiguredError)
      ? hintMutation.error.message
      : null;

  const queryResult = executeMutation.data ?? null;
  const queryError = executeMutation.error?.message ?? null;
  const resetError = resetMutation.error?.message ?? null;
  const gradingResult = gradeMutation.data ?? null;
  const gradingError = gradeMutation.error?.message ?? null;
  const progress = progressState.data
    ? { attemptCount: progressState.data.attemptCount, isCompleted: progressState.data.isCompleted }
    : null;

  const sortedIds = (listQuery.data ?? []).map((a) => a.id).sort((a, b) => a - b);
  const currentIndex = sortedIds.indexOf(assignment.id);
  const prevId = currentIndex > 0 ? sortedIds[currentIndex - 1] : null;
  const nextId = currentIndex >= 0 && currentIndex < sortedIds.length - 1 ? sortedIds[currentIndex + 1] : null;
  const position = currentIndex >= 0 ? `${currentIndex + 1} / ${sortedIds.length}` : null;

  const hiddenTestCount = assignment.testCases.filter((t) => t.isHidden).length;
  const difficulty = difficultyStyles[assignment.difficulty];
  const tables = assignment.sampleTables ?? [];

  const hintExhausted = hint !== null && hint.requestsRemaining <= 0;

  const resultTabs: { value: ResultTab; label: string; badge?: string }[] = [
    { value: "output", label: "Output" },
    {
      value: "submission",
      label: "Submission",
      badge: gradingResult ? (gradingResult.passed ? "passed" : "failed") : undefined,
    },
    { value: "hint", label: "Hint", badge: hint ? `${hint.hintLevel}/4` : undefined },
  ];

  const saveStatus = progressState.failed ? (
    <span className="flex items-center gap-1.5 text-red-600" role="status">
      Couldn&apos;t save.
      <button type="button" className="underline" onClick={() => progressState.save({ lastQuery: sqlQuery })}>
        Retry
      </button>
    </span>
  ) : progressState.saving ? (
    <span className="flex items-center gap-1.5 text-neutral-500" role="status">
      <Loader2 className="size-3 animate-spin" />
      Saving...
    </span>
  ) : sqlQuery.trim() && progressState.saved ? (
    <span className="flex items-center gap-1.5 text-neutral-500" role="status">
      <Check className="size-3 text-emerald-600" />
      Draft saved
    </span>
  ) : null;

  return (
    <div className="flex min-h-[calc(100dvh-65px)] flex-col bg-neutral-50 lg:h-[calc(100dvh-65px)] lg:overflow-hidden">
      <header className="z-20 flex shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/assignments"
            aria-label="All problems"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm text-neutral-500 transition-colors hover:text-neutral-900"
          >
            <LayoutList className="size-4 sm:hidden" aria-hidden="true" />
            <ArrowLeft className="hidden size-4 sm:block" aria-hidden="true" />
            <span className="hidden sm:inline">All problems</span>
          </Link>
          <span className="hidden h-4 w-px bg-neutral-200 sm:block" aria-hidden="true" />
          <div className="flex items-center gap-1">
            {prevId !== null ? (
              <Link
                href={`/assignments/${prevId}`}
                aria-label="Previous problem"
                className="p-1.5 text-neutral-500 hover:text-neutral-900"
              >
                <ArrowLeft className="size-4" />
              </Link>
            ) : null}
            {position && <span className="font-mono text-xs text-neutral-500">{position}</span>}
            {nextId !== null ? (
              <Link
                href={`/assignments/${nextId}`}
                aria-label="Next problem"
                className="p-1.5 text-neutral-500 hover:text-neutral-900"
              >
                <ArrowRight className="size-4" />
              </Link>
            ) : null}
          </div>
        </div>

        <div className="text-sm">
          {sandboxLoading ? (
            <div className="flex items-center gap-2 text-neutral-500" role="status">
              <Loader2 className="size-4 animate-spin" />
              <SandboxWaitMessage slow={sandbox.slow} />
            </div>
          ) : sandboxReady ? (
            <div className="flex items-center gap-2.5 text-neutral-600" role="status">
              <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Database ready
            </div>
          ) : (
            <span className="flex items-center gap-3 text-red-600" role="alert">
              {sandboxError ?? "Couldn't get this problem ready."}
              <Button variant="outline" size="sm" onClick={() => sandbox.retry()}>
                Retry
              </Button>
            </span>
          )}
        </div>
      </header>

      <div role="tablist" aria-label="Workspace view" className="grid shrink-0 grid-cols-2 border-b border-neutral-200 bg-white lg:hidden">
        {(["problem", "solve"] as const).map((view) => (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={mobileView === view}
            onClick={() => setMobileView(view)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600",
              mobileView === view ? "border-emerald-600 text-neutral-900" : "border-transparent text-neutral-500",
            )}
          >
            {view === "problem" ? "Problem" : "Write SQL"}
          </button>
        ))}
      </div>

      <main className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section
          className={cn(panelClass, "min-h-0 flex-col", mobileView === "problem" ? "flex" : "hidden lg:flex")}
          aria-label="Problem details"
        >
          <div className="flex shrink-0 flex-col gap-3 border-b border-neutral-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                  difficulty.className,
                )}
              >
                {difficulty.label}
              </span>
              {progress?.isCompleted && (
                <span className="inline-flex items-center gap-1 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <Check className="size-3" />
                  Solved
                </span>
              )}
              {progress && progress.attemptCount > 0 && (
                <span className="font-mono text-xs text-neutral-500">
                  {progress.attemptCount} attempt{progress.attemptCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">{assignment.title}</h1>
            {assignment.description && (
              <p className="text-sm leading-relaxed text-neutral-600">{assignment.description}</p>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <div className="flex flex-col gap-8">
              <div className="flex flex-col gap-3">
                <h2 className={sectionHeadingClass}>Problem</h2>
                <ProblemPanel question={assignment.question} />
              </div>

              {tables.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h2 className={sectionHeadingClass}>
                    Schema <span className="text-neutral-400">· {tables.length} table{tables.length === 1 ? "" : "s"}</span>
                  </h2>
                  <SchemaPanel tables={tables} />
                </div>
              )}

              {assignment.testCases.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h2 className={sectionHeadingClass}>
                    Expected results <span className="text-neutral-400">· {assignment.testCases.length}</span>
                  </h2>
                  <TestsPanel testCases={assignment.testCases} />
                </div>
              )}

              <Button className="lg:hidden" onClick={() => setMobileView("solve")}>
                Write your SQL
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </section>

        <div className={cn("min-h-0 flex-col gap-4", mobileView === "solve" ? "flex" : "hidden lg:flex")}>
          <section className={cn(panelClass, "flex min-h-0 flex-col lg:flex-[1.1]")} aria-label="SQL editor">
            <div className="h-72 flex-none overflow-hidden lg:min-h-0 lg:flex-1 transition-colors focus-within:ring-[3px] focus-within:ring-inset focus-within:ring-emerald-600/20 lg:h-auto">
              <SQLEditor
                value={sqlQuery}
                onChange={setSqlQuery}
                onRun={runner.run}
                disabled={busy}
                placeholder="Write your SQL query here..."
                schema={tables}
              />
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-neutral-200 px-4 py-3">
              <div className="flex items-center gap-3 text-xs">
                <ResetSandboxButton
                  resetting={resetMutation.isPending}
                  disabled={!sandboxReady || executeMutation.isPending || gradeMutation.isPending}
                  onReset={() => resetMutation.mutate()}
                />
                {saveStatus}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  onClick={runner.requestHint}
                  disabled={busy || hintMutation.isPending || hintExhausted || !sqlQuery.trim()}
                  className="border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  title={hintExhausted ? "No hints left for now" : undefined}
                >
                  {hintMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Thinking...
                    </>
                  ) : (
                    <>
                      <Lightbulb className="size-4" />
                      {hint ? "Next hint" : "Hint"}
                    </>
                  )}
                </Button>
                <Button variant="outline" onClick={runner.run} disabled={busy || !sqlQuery.trim()}>
                  {executeMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {jobPhaseLabel(executePhase)}
                    </>
                  ) : (
                    <>
                      <Play className="size-4" />
                      Run
                      <kbd className="ml-1 hidden font-mono text-[10px] text-neutral-400 sm:inline">Ctrl+Enter</kbd>
                    </>
                  )}
                </Button>
                <Button variant="success" onClick={runner.submit} disabled={busy || !sqlQuery.trim()}>
                  {gradeMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {jobPhaseLabel(gradePhase)}
                    </>
                  ) : (
                    <>
                      <Send className="size-4" />
                      Submit
                    </>
                  )}
                </Button>
              </div>
            </div>
          </section>

          <section
            ref={resultsRef}
            className={cn(panelClass, "flex min-h-48 flex-col lg:min-h-0 lg:flex-1")}
            aria-label="Results"
          >
            <TabBar label="Result views" active={resultTab} onChange={setResultTab} tabs={resultTabs} />
            <div className="min-h-0 flex-1 overflow-y-auto p-4" role="tabpanel" aria-live="polite">
              {resultTab === "output" &&
                (resetError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Reset failed</AlertTitle>
                    <AlertDescription>{resetError}</AlertDescription>
                  </Alert>
                ) : queryError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>{queryError}</AlertDescription>
                  </Alert>
                ) : queryResult ? (
                  <StatementResults
                    statements={queryResult.statements}
                    aborted={queryResult.aborted}
                    executionTime={queryResult.executionTime}
                  />
                ) : (
                  <EmptyState>Run your query to see its output here. Nothing is graded until you submit.</EmptyState>
                ))}

              {resultTab === "submission" &&
                (gradingError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Grading error</AlertTitle>
                    <AlertDescription>{gradingError}</AlertDescription>
                  </Alert>
                ) : gradingResult ? (
                  <GradingFeedback
                    result={gradingResult}
                    testCases={assignment.testCases}
                    nextAssignmentId={nextId}
                  />
                ) : (
                  <EmptyState>
                    Submit to grade your query against {assignment.testCases.length} test
                    {assignment.testCases.length === 1 ? "" : "s"}
                    {hiddenTestCount > 0 && `, including ${hiddenTestCount} hidden`}.
                  </EmptyState>
                ))}

              {resultTab === "hint" &&
                (hintMutation.isPending ? (
                  <HintProgress />
                ) : hint ? (
                  <Alert variant="warning">
                    <AlertTitle className="flex items-center justify-between">
                      <span>
                        Hint {hint.hintLevel} of 4
                        {hint.conceptTag && <span className="ml-2 font-normal opacity-80">· {hint.conceptTag}</span>}
                      </span>
                      <button
                        type="button"
                        onClick={resetHint}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2"
                        aria-label="Dismiss hint"
                      >
                        <X className="size-4" />
                      </button>
                    </AlertTitle>
                    <AlertDescription>
                      <p>{hint.hintText}</p>
                      <p className="mt-2 text-xs opacity-80">
                        {hint.requestsRemaining > 0
                          ? `${hint.requestsRemaining} hint request${hint.requestsRemaining === 1 ? "" : "s"} left. Each one is a little more specific.`
                          : "No hint requests left for now."}
                      </p>
                    </AlertDescription>
                  </Alert>
                ) : hintNotConfigured ? (
                  <Alert variant="destructive">
                    <AlertTitle>Hints unavailable</AlertTitle>
                    <AlertDescription>AI hints aren&apos;t configured on this server yet.</AlertDescription>
                  </Alert>
                ) : hintError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Hint error</AlertTitle>
                    <AlertDescription>{hintError}</AlertDescription>
                  </Alert>
                ) : (
                  <EmptyState>
                    Stuck? Write what you have and ask for a hint. Hints start as nudges and get more specific.
                  </EmptyState>
                ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function SandboxWaitMessage({ slow }: { slow: boolean }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);

    return () => clearInterval(timer);
  }, []);

  if (slow) return <>Taking longer than usual. The background worker may be offline.</>;
  if (seconds < 4) return <>Preparing your database...</>;

  return (
    <>
      Setting up your private database. The first visit to a problem takes about 10-15 seconds.{" "}
      <span className="font-mono text-xs text-neutral-400">{seconds}s</span>
    </>
  );
}

function HintProgress() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);

    return () => clearInterval(timer);
  }, []);

  const message =
    seconds < 8
      ? "Reading your query and the problem..."
      : seconds < 20
        ? "Working out a nudge that won't give the answer away..."
        : "Still working. Hints can take up to a minute when the AI is busy.";

  return (
    <div className="flex items-center justify-center gap-3 px-2 py-6 text-sm text-neutral-600" role="status">
      <Loader2 className="size-4 shrink-0 animate-spin text-amber-600" aria-hidden="true" />
      <span>
        {message} <span className="font-mono text-xs text-neutral-400">{seconds}s</span>
      </span>
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-6 text-center text-sm text-neutral-500">{children}</p>;
}

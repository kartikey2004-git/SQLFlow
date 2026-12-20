"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, EyeOff, XCircle } from "lucide-react";
import { cn } from "@sql-learn/ui/lib/utils";
import { Button } from "@sql-learn/ui/components/button";
import type { GradingResult, VisibleTestCase } from "@sql-learn/types";
import { StatementResults } from "@/components/assignments/statement-results";
import { ResultDiff, gradedStatement } from "@/components/assignments/result-diff";

interface GradingFeedbackProps {
  result: GradingResult;
  testCases: VisibleTestCase[];
  nextAssignmentId: number | null;
}

export function GradingFeedback({ result, testCases, nextAssignmentId }: GradingFeedbackProps) {
  const testById = new Map(testCases.map((test, index) => [test.id, { test, index }]));
  const passedCount = result.results.filter((r) => r.passed).length;
  const graded = gradedStatement(result.statements);
  let hiddenSeen = 0;

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-2 border p-4",
          result.passed ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50",
        )}
        role="status"
      >
        {result.passed ? (
          <CheckCircle2 className="size-6 shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <XCircle className="size-6 shrink-0 text-red-600" aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={cn("font-semibold", result.passed ? "text-emerald-900" : "text-red-900")}>
            {result.passed ? "Solved! All tests passed." : "Not quite yet."}
          </span>
          <span className="text-sm text-neutral-600">
            {passedCount} of {result.results.length} tests passed · score {result.score}% ·{" "}
            <span className="font-mono text-xs">{result.executionTime} ms</span>
          </span>
        </div>
        {result.passed && nextAssignmentId !== null && (
          <Button asChild variant="success">
            <Link href={`/assignments/${nextAssignmentId}`}>
              Next problem
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        )}
      </div>

      {result.results.length > 0 && (
        <ul className="divide-y divide-neutral-100 border border-neutral-200 bg-white">
          {result.results.map((r) => {
            const entry = testById.get(r.testCaseId);
            const label = r.isHidden
              ? `Hidden test ${++hiddenSeen}`
              : (entry?.test.name ?? `Test case ${(entry?.index ?? 0) + 1}`);

            return (
              <li key={r.testCaseId} className="flex items-start gap-3 px-4 py-3">
                {r.passed ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Passed" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-label="Failed" />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium text-neutral-900">
                    {label}
                    {r.isHidden && <EyeOff className="size-3.5 text-neutral-400" aria-hidden="true" />}
                  </span>
                  {!r.passed && !r.isHidden && r.reason && (
                    <span className="text-sm text-neutral-600">{r.reason}</span>
                  )}
                  {!r.passed && !r.isHidden && graded && entry?.test.expectedOutput && (
                    <ResultDiff expectedOutput={entry.test.expectedOutput} statement={graded} />
                  )}
                  {!r.passed && r.isHidden && (
                    <span className="text-xs text-neutral-500">Details are hidden for this test.</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {result.statements && result.statements.length > 0 && (
        <StatementResults
          statements={result.statements}
          aborted={result.statements.some((st) => st.error)}
        />
      )}
    </div>
  );
}

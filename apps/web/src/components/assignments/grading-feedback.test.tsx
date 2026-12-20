import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GradingResult, VisibleTestCase } from "@sql-learn/types";
import { GradingFeedback } from "./grading-feedback";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const tests: VisibleTestCase[] = [
  { id: 1, name: "Sample case", isHidden: false },
  { id: 2, name: null, isHidden: true },
];

const result = (overrides: Partial<GradingResult>): GradingResult => ({
  submissionId: 1,
  passed: false,
  score: 50,
  executionTime: 12,
  rowCount: 0,
  results: [],
  ...overrides,
});

describe("GradingFeedback", () => {
  it("celebrates a pass and links to the next problem", () => {
    render(
      <GradingFeedback
        result={result({
          passed: true,
          score: 100,
          results: [
            { testCaseId: 1, isHidden: false, passed: true },
            { testCaseId: 2, isHidden: true, passed: true },
          ],
        })}
        testCases={tests}
        nextAssignmentId={7}
      />,
    );

    expect(screen.getByText(/all tests passed/i)).toBeInTheDocument();
    expect(screen.getByText(/2 of 2 tests passed/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /next problem/i })).toHaveAttribute("href", "/assignments/7");
  });

  it("shows the reason for a failed visible test but never reveals hidden test details", () => {
    render(
      <GradingFeedback
        result={result({
          results: [
            { testCaseId: 1, isHidden: false, passed: false, reason: "Expected 3 rows, got 2" },
            { testCaseId: 2, isHidden: true, passed: false, reason: "secret expected output" },
          ],
        })}
        testCases={tests}
        nextAssignmentId={7}
      />,
    );

    expect(screen.getByText(/not quite yet/i)).toBeInTheDocument();
    expect(screen.getByText("Sample case")).toBeInTheDocument();
    expect(screen.getByText("Expected 3 rows, got 2")).toBeInTheDocument();
    expect(screen.getByText("Hidden test 1")).toBeInTheDocument();
    expect(screen.queryByText(/secret expected output/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /next problem/i })).not.toBeInTheDocument();
  });

  it("does not offer a next problem on the last assignment", () => {
    render(
      <GradingFeedback
        result={result({ passed: true, results: [{ testCaseId: 1, isHidden: false, passed: true }] })}
        testCases={tests}
        nextAssignmentId={null}
      />,
    );

    expect(screen.queryByRole("link", { name: /next problem/i })).not.toBeInTheDocument();
  });
});

describe("GradingFeedback diff", () => {
  it("shows an expected-vs-yours comparison for a failed visible test, never for hidden ones", () => {
    const withExpected: VisibleTestCase[] = [
      { id: 1, name: "Sample case", isHidden: false, expectedOutput: { type: "table", value: [{ count: 2 }] } },
      { id: 2, name: null, isHidden: true },
    ];

    render(
      <GradingFeedback
        result={result({
          results: [
            { testCaseId: 1, isHidden: false, passed: false, reason: "Row 1 values do not match expected output" },
            { testCaseId: 2, isHidden: true, passed: false },
          ],
          statements: [
            { index: 0, command: "SELECT", rowCount: 1, columns: ["count"], rows: [{ count: 4 }], truncated: false, durationMs: 1 },
          ],
        })}
        testCases={withExpected}
        nextAssignmentId={null}
      />,
    );

    expect(screen.getAllByTestId("result-diff")).toHaveLength(1);
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { StatementResult } from "@sql-learn/types";
import { ResultDiff, buildResultDiff, gradedStatement } from "./result-diff";

const statement = (columns: string[], rows: Record<string, unknown>[], extra: Partial<StatementResult> = {}): StatementResult => ({
  index: 0,
  command: "SELECT",
  rowCount: rows.length,
  columns,
  rows,
  truncated: false,
  durationMs: 1,
  ...extra,
});

describe("buildResultDiff", () => {
  it("flags the differing cell and ignores numeric formatting differences", () => {
    const diff = buildResultDiff(
      [{ name: "Pen", price: 2.5 }, { name: "Mug", price: 8 }],
      statement(["name", "price"], [{ name: "Pen", price: "2.50" }, { name: "Cup", price: 8 }]),
    );

    expect(diff.hasDifferences).toBe(true);
    expect(diff.differingCells.has(0)).toBe(false);
    expect([...(diff.differingCells.get(1) ?? [])]).toEqual(["name"]);
  });

  it("reports missing and extra columns and a row count mismatch", () => {
    const diff = buildResultDiff([{ count: 2 }], statement(["total", "x"], [{ total: 2, x: 1 }, { total: 3, x: 2 }]));

    expect(diff.missingColumns).toEqual(["count"]);
    expect(diff.extraColumns).toEqual(["total", "x"]);
    expect(diff.rowCountMismatch).toBe(true);
  });

  it("treats a scalar expected value as a single cell under your column name", () => {
    const diff = buildResultDiff(2, statement(["count"], [{ count: 4 }]));

    expect(diff.missingColumns).toEqual([]);
    expect([...(diff.differingCells.get(0) ?? [])]).toEqual(["count"]);
  });

  it("reports no difference for matching output", () => {
    expect(buildResultDiff([{ a: 1 }], statement(["a"], [{ a: 1 }])).hasDifferences).toBe(false);
  });
});

describe("gradedStatement", () => {
  it("picks the last statement that returned columns without an error", () => {
    const a = statement(["a"], [{ a: 1 }]);
    const failed = statement([], [], { error: { message: "boom" } });

    expect(gradedStatement([a, failed])).toBe(a);
    expect(gradedStatement([failed])).toBeNull();
    expect(gradedStatement(undefined)).toBeNull();
  });
});

describe("ResultDiff", () => {
  it("renders expected and actual side by side with an explanation", () => {
    render(
      <ResultDiff
        expectedOutput={{ type: "table", value: [{ count: 2 }] }}
        statement={statement(["count"], [{ count: 4 }])}
      />,
    );

    expect(screen.getByText("Expected")).toBeInTheDocument();
    expect(screen.getByText("Your output")).toBeInTheDocument();
    expect(screen.getByText(/highlighted cells differ/i)).toBeInTheDocument();
  });
});

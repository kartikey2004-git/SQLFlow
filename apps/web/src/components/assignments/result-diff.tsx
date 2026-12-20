"use client";

import { cn } from "@sql-learn/ui/lib/utils";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@sql-learn/ui/components/table";
import type { StatementResult, VisibleTestCase } from "@sql-learn/types";

type Row = Record<string, unknown>;

export interface Grid {
  columns: string[];
  rows: Row[];
}

export interface ResultDiffModel {
  expected: Grid;
  actual: Grid;
  /** Columns in the expected output that your output lacks, and vice versa. */
  missingColumns: string[];
  extraColumns: string[];
  /** rowIndex -> set of columns whose value differs (only for rows present on both sides). */
  differingCells: Map<number, Set<string>>;
  rowCountMismatch: boolean;
  hasDifferences: boolean;
}

const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

const toGrid = (value: unknown, scalarColumn: string): Grid => {
  if (Array.isArray(value)) {
    if (value.length > 0 && value.every(isRow)) {
      const columns: string[] = [];

      for (const row of value) for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);

      return { columns, rows: value };
    }

    return { columns: [scalarColumn], rows: value.map((v) => ({ [scalarColumn]: v })) };
  }

  if (isRow(value)) return { columns: Object.keys(value), rows: [value] };

  return { columns: [scalarColumn], rows: [{ [scalarColumn]: value }] };
};

const looseEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return (a ?? null) === (b ?? null);

  const numA = typeof a === "number" ? a : typeof a === "string" && a.trim() !== "" ? Number(a) : NaN;
  const numB = typeof b === "number" ? b : typeof b === "string" && b.trim() !== "" ? Number(b) : NaN;

  if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA === numB;

  return JSON.stringify(a) === JSON.stringify(b);
};

/** Compares like the grader does: row by row, in order, column by column. */
export const buildResultDiff = (expectedValue: unknown, actualStatement: StatementResult): ResultDiffModel => {
  const actual: Grid = { columns: actualStatement.columns, rows: actualStatement.rows };
  const scalarColumn = actual.columns.length === 1 ? (actual.columns[0] as string) : "value";
  const expected = toGrid(expectedValue, scalarColumn);

  const missingColumns = expected.columns.filter((c) => !actual.columns.includes(c));
  const extraColumns = actual.columns.filter((c) => !expected.columns.includes(c));
  const shared = expected.columns.filter((c) => actual.columns.includes(c));

  const differingCells = new Map<number, Set<string>>();
  const common = Math.min(expected.rows.length, actual.rows.length);

  for (let i = 0; i < common; i++) {
    const cells = new Set<string>();

    for (const column of shared) {
      if (!looseEqual(expected.rows[i]?.[column], actual.rows[i]?.[column])) cells.add(column);
    }

    if (cells.size > 0) differingCells.set(i, cells);
  }

  const rowCountMismatch = expected.rows.length !== actual.rows.length;

  return {
    expected,
    actual,
    missingColumns,
    extraColumns,
    differingCells,
    rowCountMismatch,
    hasDifferences:
      rowCountMismatch || missingColumns.length > 0 || extraColumns.length > 0 || differingCells.size > 0,
  };
};

/** The statement the grader looked at: the last one that returned columns without erroring. */
export const gradedStatement = (statements: StatementResult[] | undefined): StatementResult | null => {
  if (!statements) return null;

  for (let i = statements.length - 1; i >= 0; i--) {
    const st = statements[i];

    if (st && !st.error && st.columns.length > 0) return st;
  }

  return null;
};

const formatCell = (value: unknown) => {
  if (value === null || value === undefined) return <span className="italic text-neutral-500">NULL</span>;
  if (value === "") return <span className="text-neutral-500">&quot;&quot;</span>;
  if (typeof value === "object") return JSON.stringify(value);

  return String(value);
};

function GridTable({
  title,
  tone,
  grid,
  differingCells,
  rowCount,
  otherRowCount,
  flaggedColumns,
}: {
  title: string;
  tone: "expected" | "actual";
  grid: Grid;
  differingCells: Map<number, Set<string>>;
  rowCount: number;
  otherRowCount: number;
  flaggedColumns: string[];
}) {
  const highlight = tone === "expected" ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900";

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-600">{title}</span>
        <span className="font-mono text-[11px] text-neutral-500">
          {rowCount} row{rowCount === 1 ? "" : "s"}
        </span>
      </div>
      <div className="max-h-56 overflow-auto border border-neutral-200 bg-white" tabIndex={0} role="region" aria-label={title}>
        <Table>
          <TableHeader className="sticky top-0 bg-neutral-50">
            <TableRow>
              {grid.columns.map((column) => (
                <TableHead
                  key={column}
                  className={cn("font-mono text-xs", flaggedColumns.includes(column) && highlight)}
                >
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {grid.rows.map((row, rowIndex) => {
              const beyondOther = rowIndex >= otherRowCount;

              return (
                <TableRow key={rowIndex} className={cn(beyondOther && (tone === "actual" ? "bg-red-50" : "bg-emerald-50"))}>
                  {grid.columns.map((column) => (
                    <TableCell
                      key={column}
                      className={cn("font-mono text-xs", differingCells.get(rowIndex)?.has(column) && highlight)}
                    >
                      {formatCell(row[column])}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

const quoteList = (items: string[]) => items.map((i) => `'${i}'`).join(", ");

export function ResultDiff({
  expectedOutput,
  statement,
}: {
  expectedOutput: NonNullable<VisibleTestCase["expectedOutput"]>;
  statement: StatementResult;
}) {
  const diff = buildResultDiff(expectedOutput.value, statement);

  if (!diff.hasDifferences) return null;

  const notes: string[] = [];

  if (diff.missingColumns.length > 0) notes.push(`Missing column${diff.missingColumns.length === 1 ? "" : "s"}: ${quoteList(diff.missingColumns)}.`);
  if (diff.extraColumns.length > 0) notes.push(`Unexpected column${diff.extraColumns.length === 1 ? "" : "s"}: ${quoteList(diff.extraColumns)}. Check the names the problem asks for.`);
  if (diff.rowCountMismatch) notes.push(`Expected ${diff.expected.rows.length} row${diff.expected.rows.length === 1 ? "" : "s"}, your query returned ${diff.actual.rows.length}.`);
  if (diff.differingCells.size > 0) notes.push("Highlighted cells differ. Rows are compared in order, so check your ORDER BY too.");

  return (
    <div className="mt-2 flex flex-col gap-3" data-testid="result-diff">
      <ul className="flex flex-col gap-0.5 text-xs text-neutral-600">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 sm:flex-row">
        <GridTable
          title="Expected"
          tone="expected"
          grid={diff.expected}
          differingCells={diff.differingCells}
          rowCount={diff.expected.rows.length}
          otherRowCount={diff.actual.rows.length}
          flaggedColumns={diff.missingColumns}
        />
        <GridTable
          title="Your output"
          tone="actual"
          grid={diff.actual}
          differingCells={diff.differingCells}
          rowCount={diff.actual.rows.length}
          otherRowCount={diff.expected.rows.length}
          flaggedColumns={diff.extraColumns}
        />
      </div>
    </div>
  );
}

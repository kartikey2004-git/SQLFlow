"use client";

import { useState } from "react";
import { cn } from "@sql-learn/ui/lib/utils";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@sql-learn/ui/components/table";
import type { AssignmentDetail, SampleTable, VisibleTestCase } from "@sql-learn/types";

const SAMPLE_ROW_LIMIT = 5;

const formatCell = (value: unknown) => {
  if (value === null || value === undefined) return <span className="italic text-neutral-500">NULL</span>;
  if (typeof value === "object") return JSON.stringify(value);

  return String(value);
};

const isRowArray = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((row) => row !== null && typeof row === "object" && !Array.isArray(row));

export function ProblemPanel({ question }: { question: string }) {
  return <p className="whitespace-pre-line text-sm leading-7 text-neutral-800">{question}</p>;
}

function SampleTableView({ table }: { table: SampleTable }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? table.rows : table.rows.slice(0, SAMPLE_ROW_LIMIT);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-mono text-sm font-semibold text-neutral-900">{table.tableName}</h3>
        <span className="font-mono text-xs text-neutral-500">
          {table.rows.length} row{table.rows.length === 1 ? "" : "s"}
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-px border border-neutral-200 bg-neutral-200 sm:grid-cols-2">
        {table.columns.map((column) => (
          <li key={column.columnName} className="flex items-center justify-between gap-3 bg-white px-3 py-2">
            <span className="font-mono text-xs text-neutral-800">{column.columnName}</span>
            <span className="font-mono text-xs text-neutral-500">{column.dataType}</span>
          </li>
        ))}
        {table.columns.length % 2 === 1 && <li aria-hidden="true" className="hidden bg-white sm:block" />}
      </ul>

      {table.rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <div
            className="max-h-80 overflow-auto border border-neutral-200"
            tabIndex={0}
            role="region"
            aria-label={`Sample rows for ${table.tableName}`}
          >
            <Table>
              <TableHeader className="sticky top-0 bg-neutral-50">
                <TableRow>
                  {table.columns.map((column) => (
                    <TableHead key={column.columnName} className="font-mono text-xs">
                      {column.columnName}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((row, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {table.columns.map((column) => (
                      <TableCell key={column.columnName} className="font-mono text-xs">
                        {formatCell(row[column.columnName])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {table.rows.length > SAMPLE_ROW_LIMIT && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="self-start text-xs font-medium text-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              {expanded ? "Show fewer rows" : `Show all ${table.rows.length} rows`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SchemaPanel({ tables }: { tables: SampleTable[] }) {
  if (tables.length === 0) {
    return <p className="text-sm text-neutral-500">No schema available for this assignment.</p>;
  }

  return (
    <div className="flex flex-col divide-y divide-neutral-100">
      {tables.map((table) => (
        <div key={table.tableName} className="py-5 first:pt-0 last:pb-0">
          <SampleTableView table={table} />
        </div>
      ))}
    </div>
  );
}

function ExpectedOutputView({ expected }: { expected: NonNullable<VisibleTestCase["expectedOutput"]> }) {
  const { type, value } = expected;

  if (isRowArray(value)) {
    const columns = Object.keys(value[0]);

    return (
      <div className="max-h-56 overflow-auto border border-neutral-200 bg-white">
        <Table>
          <TableHeader className="sticky top-0 bg-neutral-50">
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column} className="font-mono text-xs">
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {value.map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {columns.map((column) => (
                  <TableCell key={column} className="font-mono text-xs">
                    {formatCell(row[column])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div className="break-all border border-neutral-200 bg-white px-3 py-2 font-mono text-xs text-neutral-700">
      <span className="text-neutral-400">{type}: </span>
      {formatCell(value)}
    </div>
  );
}

export function TestsPanel({ testCases }: { testCases: AssignmentDetail["testCases"] }) {
  if (testCases.length === 0) {
    return <p className="text-sm text-neutral-500">No test cases for this assignment.</p>;
  }

  const hiddenCount = testCases.filter((t) => t.isHidden).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-neutral-500">
        Your query is graded against {testCases.length} test{testCases.length === 1 ? "" : "s"}
        {hiddenCount > 0 && ` (${hiddenCount} hidden until you submit)`}. Expected output is shown where available.
      </p>
      <ul className="flex flex-col gap-4">
        {testCases.map((test, index) => (
          <li key={test.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-neutral-900">{test.name ?? `Test case ${index + 1}`}</span>
              <span
                className={cn(
                  "shrink-0 px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                  test.isHidden
                    ? "bg-neutral-100 text-neutral-600 ring-neutral-200"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-200",
                )}
              >
                {test.isHidden ? "Hidden" : "Visible"}
              </span>
            </div>
            {test.isHidden ? (
              <span className="text-xs text-neutral-500">Expected output is hidden until you submit.</span>
            ) : test.expectedOutput ? (
              <ExpectedOutputView expected={test.expectedOutput} />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

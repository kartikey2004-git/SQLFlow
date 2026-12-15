import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { SampleTable } from "@sql-learn/types";
import { SchemaPanel, TestsPanel } from "./problem-panels";

const table = (rowCount: number, columnCount = 2): SampleTable => ({
  tableName: "employees",
  columns: Array.from({ length: columnCount }, (_, i) => ({ columnName: `col${i}`, dataType: "integer" })),
  rows: Array.from({ length: rowCount }, (_, r) =>
    Object.fromEntries(Array.from({ length: columnCount }, (_, c) => [`col${c}`, r * 10 + c])),
  ),
});

describe("SchemaPanel", () => {
  it("shows five sample rows and expands to all on request", async () => {
    render(<SchemaPanel tables={[table(8)]} />);
    expect(screen.getAllByRole("row")).toHaveLength(6);

    await userEvent.click(screen.getByRole("button", { name: /show all 8 rows/i }));
    expect(screen.getAllByRole("row")).toHaveLength(9);

    await userEvent.click(screen.getByRole("button", { name: /show fewer rows/i }));
    expect(screen.getAllByRole("row")).toHaveLength(6);
  });

  it("offers no toggle when every row already fits", () => {
    render(<SchemaPanel tables={[table(3)]} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("pads an odd column count so the grid shows no grey gap", () => {
    const { container } = render(<SchemaPanel tables={[table(1, 3)]} />);
    expect(container.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(1);
  });

  it("does not pad an even column count", () => {
    const { container } = render(<SchemaPanel tables={[table(1, 4)]} />);
    expect(container.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(0);
  });

  it("explains when there is no schema", () => {
    render(<SchemaPanel tables={[]} />);
    expect(screen.getByText(/no schema available/i)).toBeInTheDocument();
  });
});

describe("TestsPanel", () => {
  it("renders expected row sets as a table and keeps hidden tests opaque", () => {
    render(
      <TestsPanel
        testCases={[
          {
            id: 1,
            name: "Basic",
            isHidden: false,
            expectedOutput: { type: "table", value: [{ id: 1, name: "A" }] },
          },
          { id: 2, name: "Edge", isHidden: true },
        ]}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "name" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "A" })).toBeInTheDocument();
    expect(screen.getByText(/hidden until you submit/i, { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText(/1 hidden until you submit/i)).toBeInTheDocument();
  });

  it("renders scalar expected values as text", () => {
    render(
      <TestsPanel testCases={[{ id: 1, name: "Count", isHidden: false, expectedOutput: { type: "count", value: 42 } }]} />,
    );

    expect(screen.getByText("42")).toBeInTheDocument();
  });

  it("handles an assignment with no tests", () => {
    render(<TestsPanel testCases={[]} />);
    expect(screen.getByText(/no test cases/i)).toBeInTheDocument();
  });
});

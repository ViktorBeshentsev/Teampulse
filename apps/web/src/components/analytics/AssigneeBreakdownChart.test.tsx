import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AssigneeBreakdownChart from "./AssigneeBreakdownChart";

describe("AssigneeBreakdownChart", () => {
  it("renders one table row per assignee plus a correctly-summed Total row", () => {
    render(
      <AssigneeBreakdownChart
        byAssignee={[
          { assigneeId: "u1", assigneeName: "Alice", taskCount: 4, storyPoints: 13 },
          { assigneeId: null, assigneeName: "Unassigned", taskCount: 2, storyPoints: 5 },
        ]}
      />,
    );

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Unassigned")).toBeInTheDocument();

    const totalRow = screen.getByText("Total").closest("tr")!;
    expect(totalRow).toHaveTextContent("6");
    expect(totalRow).toHaveTextContent("18");
  });

  it("renders a Total row of zeros for an empty assignee list", () => {
    render(<AssigneeBreakdownChart byAssignee={[]} />);

    const totalRow = screen.getByText("Total").closest("tr")!;
    expect(totalRow.textContent).toBe("Total00");
  });
});

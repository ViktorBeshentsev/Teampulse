import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTask } from "../hooks/useTasks";
import SubtaskParentHeader from "./SubtaskParentHeader";

vi.mock("../hooks/useTasks", () => ({
  useTask: vi.fn(),
}));

describe("SubtaskParentHeader", () => {
  beforeEach(() => {
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
  });

  it("renders nothing when there is no parentTaskId", () => {
    const { container } = render(<SubtaskParentHeader parentTaskId={undefined} />);

    expect(container).toBeEmptyDOMElement();
    expect(useTask).toHaveBeenCalledWith(undefined);
  });

  it("renders nothing while the parent hasn't loaded yet", () => {
    const { container } = render(<SubtaskParentHeader parentTaskId="parent-1" />);

    expect(container).toBeEmptyDOMElement();
    expect(useTask).toHaveBeenCalledWith("parent-1");
  });

  it("renders the parent's key and title once loaded", () => {
    vi.mocked(useTask).mockReturnValue({
      data: {
        id: "parent-1",
        title: "Fix Branching Activity",
        workspaceId: "ws-1",
        columnId: "col-1",
        key: "TP-5",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    } as ReturnType<typeof useTask>);

    render(<SubtaskParentHeader parentTaskId="parent-1" />);

    expect(screen.getByText("TP-5 Fix Branching Activity")).toBeInTheDocument();
  });
});

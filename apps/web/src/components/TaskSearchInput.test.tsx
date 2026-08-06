import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TaskSearchInput from "./TaskSearchInput";

describe("TaskSearchInput", () => {
  it("reflects the current value", () => {
    render(<TaskSearchInput value="deploy" onChange={() => {}} />);

    expect(screen.getByRole("textbox", { name: "Search tasks" })).toHaveValue("deploy");
  });

  it("calls onChange as the user types", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<TaskSearchInput value="" onChange={onChange} />);

    await user.type(screen.getByRole("textbox", { name: "Search tasks" }), "abc");

    expect(onChange).toHaveBeenCalledWith("a");
    expect(onChange).toHaveBeenCalledWith("b");
    expect(onChange).toHaveBeenCalledWith("c");
  });
});

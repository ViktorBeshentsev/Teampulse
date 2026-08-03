import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PriorityFilter from "./PriorityFilter";

describe("PriorityFilter", () => {
  it("renders an option per priority plus All", () => {
    render(<PriorityFilter value="all" onChange={() => {}} />);

    expect(screen.getByRole("option", { name: "All priorities" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "low" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "medium" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "high" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "urgent" })).toBeInTheDocument();
  });

  it("reflects the selected priority", () => {
    render(<PriorityFilter value="high" onChange={() => {}} />);

    expect(screen.getByRole("combobox", { name: "Priority filter" })).toHaveValue("high");
  });

  it("calls onChange with the selected priority", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PriorityFilter value="all" onChange={onChange} />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Priority filter" }), "urgent");

    expect(onChange).toHaveBeenCalledWith("urgent");
  });

  it("calls onChange with 'all' when All is selected", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PriorityFilter value="high" onChange={onChange} />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Priority filter" }), "all");

    expect(onChange).toHaveBeenCalledWith("all");
  });
});

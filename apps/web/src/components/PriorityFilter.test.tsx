import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PriorityFilter from "./PriorityFilter";

describe("PriorityFilter", () => {
  it("renders a button per priority plus All", () => {
    render(<PriorityFilter value="all" onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "All" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "low" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "medium" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "high" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "urgent" })).toBeInTheDocument();
  });

  it("reflects the selected priority", () => {
    render(<PriorityFilter value="high" onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "high" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "low" })).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onChange with the selected priority", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PriorityFilter value="all" onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "urgent" }));

    expect(onChange).toHaveBeenCalledWith("urgent");
  });

  it("calls onChange with 'all' when All is clicked", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PriorityFilter value="high" onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "All" }));

    expect(onChange).toHaveBeenCalledWith("all");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import StatusFilter from "./StatusFilter";

describe("StatusFilter", () => {
  it("renders an option per status plus All", () => {
    render(<StatusFilter value="all" onChange={() => {}} />);

    expect(screen.getByRole("option", { name: "All statuses" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "todo" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "in progress" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "review" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "done" })).toBeInTheDocument();
  });

  it("reflects the selected status", () => {
    render(<StatusFilter value="done" onChange={() => {}} />);

    expect(screen.getByRole("combobox", { name: "Status filter" })).toHaveValue("done");
  });

  it("calls onChange with the selected status", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StatusFilter value="all" onChange={onChange} />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Status filter" }), "review");

    expect(onChange).toHaveBeenCalledWith("review");
  });

  it("calls onChange with 'all' when All is selected", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StatusFilter value="done" onChange={onChange} />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Status filter" }), "all");

    expect(onChange).toHaveBeenCalledWith("all");
  });
});

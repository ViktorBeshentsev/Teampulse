import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import SortSelect from "./SortSelect";

describe("SortSelect", () => {
  it("renders an option for each sort mode", () => {
    render(<SortSelect value="default" onChange={() => {}} />);

    expect(screen.getByRole("option", { name: "Default order" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Title (A–Z)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Priority (Urgent → Low)" })).toBeInTheDocument();
  });

  it("reflects the current sort option", () => {
    render(<SortSelect value="priority" onChange={() => {}} />);

    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("priority");
  });

  it("calls onChange with the selected option", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SortSelect value="default" onChange={onChange} />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "title");

    expect(onChange).toHaveBeenCalledWith("title");
  });
});

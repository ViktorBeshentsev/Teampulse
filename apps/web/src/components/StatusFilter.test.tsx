import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import StatusFilter from "./StatusFilter";

describe("StatusFilter", () => {
  it("renders a button per status plus All", () => {
    render(<StatusFilter value="all" onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "All" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "todo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "in progress" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "review" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "done" })).toBeInTheDocument();
  });

  it("marks the active status", () => {
    render(<StatusFilter value="done" onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "done" })).toHaveClass("active");
    expect(screen.getByRole("button", { name: "All" })).not.toHaveClass("active");
  });

  it("calls onChange with the clicked status", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StatusFilter value="all" onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "review" }));

    expect(onChange).toHaveBeenCalledWith("review");
  });

  it("calls onChange with 'all' when the All button is clicked", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StatusFilter value="done" onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "All" }));

    expect(onChange).toHaveBeenCalledWith("all");
  });
});

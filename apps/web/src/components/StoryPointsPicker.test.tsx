import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import StoryPointsPicker from "./StoryPointsPicker";

describe("StoryPointsPicker", () => {
  it("renders a button for None plus every Fibonacci value", () => {
    render(<StoryPointsPicker value={undefined} onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "None" })).toBeInTheDocument();
    for (const points of [0, 1, 2, 3, 5, 8, 13, 21]) {
      expect(screen.getByRole("button", { name: String(points) })).toBeInTheDocument();
    }
  });

  it("reflects the selected value", () => {
    render(<StoryPointsPicker value={5} onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "5" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onChange with the selected value", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StoryPointsPicker value={undefined} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "8" }));

    expect(onChange).toHaveBeenCalledWith(8);
  });

  it("calls onChange with undefined when None is clicked", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StoryPointsPicker value={3} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "None" }));

    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});

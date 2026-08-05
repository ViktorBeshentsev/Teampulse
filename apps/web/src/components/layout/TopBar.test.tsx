import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TopBar from "./TopBar";

describe("TopBar", () => {
  it("renders the page title", () => {
    render(<TopBar title="Board" />);

    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
  });

  it("renders a placeholder user icon when no rightSlot is given", () => {
    render(<TopBar title="Board" />);

    expect(screen.getByLabelText("Current user")).toBeInTheDocument();
  });

  it("renders a custom rightSlot instead of the placeholder when given", () => {
    render(<TopBar title="Board" rightSlot={<button>Log out</button>} />);

    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Current user")).not.toBeInTheDocument();
  });
});

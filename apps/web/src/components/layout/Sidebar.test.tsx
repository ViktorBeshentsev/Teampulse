import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Sidebar from "./Sidebar";

describe("Sidebar", () => {
  it("renders the Board nav item", () => {
    render(<Sidebar />);

    expect(screen.getByRole("link", { name: "Board" })).toBeInTheDocument();
  });

  it("renders the app name", () => {
    render(<Sidebar />);

    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
  });
});

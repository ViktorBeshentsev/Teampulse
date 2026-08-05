import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AppShell from "./AppShell";

describe("AppShell", () => {
  it("renders the sidebar, top bar, and children content", () => {
    render(
      <AppShell>
        <p>Board content</p>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Board" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
    expect(screen.getByText("Board content")).toBeInTheDocument();
  });

  it("uses a custom title when given", () => {
    render(
      <AppShell title="Settings">
        <p>Settings content</p>
      </AppShell>,
    );

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
  });
});

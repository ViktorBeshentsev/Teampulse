import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import ExportDropdown from "./ExportDropdown";

describe("ExportDropdown", () => {
  it("hides the export links until the Export button is clicked", () => {
    render(<ExportDropdown workspaceId="ws-1" />);

    expect(screen.queryByText("Export as Excel")).not.toBeInTheDocument();
    expect(screen.queryByText("Export as PDF")).not.toBeInTheDocument();
  });

  it("shows xlsx and pdf export links with the correct hrefs once opened", async () => {
    const user = userEvent.setup();
    render(<ExportDropdown workspaceId="ws-1" />);

    await user.click(screen.getByRole("button", { name: "Export" }));

    expect(screen.getByText("Export as Excel")).toHaveAttribute(
      "href",
      "/workspaces/ws-1/analytics/export?format=xlsx",
    );
    expect(screen.getByText("Export as PDF")).toHaveAttribute(
      "href",
      "/workspaces/ws-1/analytics/export?format=pdf",
    );
  });

  it("closes after selecting an export option", async () => {
    const user = userEvent.setup();
    render(<ExportDropdown workspaceId="ws-1" />);

    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(screen.getByText("Export as Excel"));

    expect(screen.queryByText("Export as Excel")).not.toBeInTheDocument();
  });
});

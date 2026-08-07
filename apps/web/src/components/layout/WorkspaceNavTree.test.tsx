import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import WorkspaceNavTree from "./WorkspaceNavTree";

// SprintTree has its own dedicated test file — stubbed here so this file
// stays focused on WorkspaceNavTree's own wiring (Epics navigates, Sprints
// toggles), not SprintTree's internals.
vi.mock("./SprintTree", () => ({
  default: ({ workspaceId }: { workspaceId: string }) => <p>Sprint tree for {workspaceId}</p>,
}));

function RouteMarker() {
  const { workspaceKey } = useParams<{ workspaceKey?: string }>();
  return <p>Landed on epics for: {workspaceKey}</p>;
}

function renderTree() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<WorkspaceNavTree workspaceId="ws-1" workspaceKey="TP" />} />
        <Route path="/workspace/:workspaceKey/epics" element={<RouteMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("WorkspaceNavTree", () => {
  it("does not render the sprint tree until Sprints is expanded", () => {
    renderTree();

    expect(screen.queryByText("Sprint tree for ws-1")).not.toBeInTheDocument();
  });

  it("expands to reveal the sprint tree when Sprints is clicked", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Sprints" }));

    expect(screen.getByText("Sprint tree for ws-1")).toBeInTheDocument();
  });

  it("collapses the sprint tree when Sprints is clicked again", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Sprints" }));
    await user.click(screen.getByRole("button", { name: "Sprints" }));

    expect(screen.queryByText("Sprint tree for ws-1")).not.toBeInTheDocument();
  });

  it("navigates to the workspace's epics page when Epics is clicked", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Epics" }));

    await screen.findByText("Landed on epics for: TP");
  });
});

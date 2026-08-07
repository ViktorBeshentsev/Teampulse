import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as workspacesApi from "../../api/workspaces";
import AppShell from "./AppShell";

vi.mock("../../api/workspaces");

function renderShell(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/AC/board/Main"]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([]);
  });

  it("renders the sidebar, top bar, and children content", () => {
    renderShell(
      <AppShell>
        <p>Board content</p>
      </AppShell>,
    );

    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
    expect(screen.getByText("Board content")).toBeInTheDocument();
  });

  it("uses a custom title when given", () => {
    renderShell(
      <AppShell title="Settings">
        <p>Settings content</p>
      </AppShell>,
    );

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
  });
});

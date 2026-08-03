import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as api from "./api/tasks";

vi.mock("./api/tasks");

function renderApp() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.listTasks).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the API health status once the check resolves", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));

    renderApp();

    await screen.findByText("API: ok");
  });

  it("shows unreachable when the health check fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    renderApp();

    await screen.findByText("API: unreachable");
  });

  it("opens and closes the create task modal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "+ New task" }));
    expect(screen.getByRole("heading", { name: "New task" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "New task" })).not.toBeInTheDocument(),
    );
  });

  it("renders the fetched tasks", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));
    vi.mocked(api.listTasks).mockResolvedValue([
      { id: "1", title: "Write docs", status: "todo", priority: "medium", createdAt: "", updatedAt: "" },
    ]);

    renderApp();

    await screen.findByText("Write docs");
  });

  it("passes a non-'all' stored status filter through to useTasks", async () => {
    localStorage.setItem("teampulse.statusFilter", "done");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));

    renderApp();

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith("done", undefined));
  });

  it("passes a non-'all' stored priority filter through to useTasks", async () => {
    localStorage.setItem("teampulse.priorityFilter", "urgent");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));

    renderApp();

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith(undefined, "urgent"));
  });

  it("shows an error message when the task list fails to load", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ status: "ok" }) }));
    vi.mocked(api.listTasks).mockRejectedValue(new Error("boom"));

    renderApp();

    await screen.findByText("Failed to load tasks.");
  });
});

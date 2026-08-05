import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BoardPage from "./BoardPage";
import * as api from "../api/tasks";
import * as usersApi from "../api/users";

vi.mock("../api/tasks");
vi.mock("../api/users");

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <BoardPage />
    </QueryClientProvider>,
  );
}

describe("BoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.listTasks).mockResolvedValue([]);
    vi.mocked(usersApi.listUsers).mockResolvedValue([]);
  });

  it("renders the fetched tasks into the board", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([
      { id: "1", title: "Write docs", status: "todo", priority: "medium", createdAt: "", updatedAt: "" },
    ]);

    renderPage();

    await screen.findByText("Write docs");
  });

  it("renders all four status columns even with no tasks", async () => {
    renderPage();

    await screen.findByText("todo");
    expect(screen.getByText("in progress")).toBeInTheDocument();
    expect(screen.getByText("review")).toBeInTheDocument();
    expect(screen.getByText("done")).toBeInTheDocument();
  });

  it("passes a non-'all' stored priority filter through to useTasks", async () => {
    localStorage.setItem("teampulse.priorityFilter", "urgent");

    renderPage();

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith(undefined, "urgent"));
  });

  it("shows an error message when the task list fails to load", async () => {
    vi.mocked(api.listTasks).mockRejectedValue(new Error("boom"));

    renderPage();

    await screen.findByText("Failed to load tasks.");
  });

  it("opens the create task modal when + New task is clicked", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "+ New task" }));

    expect(screen.getByRole("heading", { name: "New task" })).toBeInTheDocument();
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as analyticsApi from "./api/analytics";
import * as api from "./api/tasks";
import * as usersApi from "./api/users";
import * as notesApi from "./api/notes";
import * as workspacesApi from "./api/workspaces";
import * as boardsApi from "./api/boards";
import * as boardColumnsApi from "./api/board-columns";
import * as epicsApi from "./api/epics";
import * as sprintsApi from "./api/sprints";
import * as notificationsApi from "./api/notifications";
import { useCurrentUser } from "./hooks/useAuth";

vi.mock("./api/tasks");
vi.mock("./api/users");
vi.mock("./api/notes");
vi.mock("./api/workspaces");
vi.mock("./api/boards");
vi.mock("./api/board-columns");
vi.mock("./api/epics");
vi.mock("./api/sprints");
vi.mock("./api/notifications");
vi.mock("./api/analytics");
vi.mock("./hooks/useAuth", async () => {
  const actual = await vi.importActual<typeof import("./hooks/useAuth")>("./hooks/useAuth");
  return {
    ...actual,
    useCurrentUser: vi.fn(),
  };
});

function renderApp(initialPath = "/") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.listTasks).mockResolvedValue([]);
    vi.mocked(api.getMyTickets).mockResolvedValue([]);
    vi.mocked(usersApi.listUsers).mockResolvedValue([]);
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Main", type: "kanban", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue([
      { id: "col-1", boardId: "board-1", label: "Todo", position: 0, createdAt: "" },
    ]);
    vi.mocked(notesApi.listNotes).mockResolvedValue([]);
    vi.mocked(epicsApi.listEpics).mockResolvedValue([]);
    vi.mocked(sprintsApi.listSprints).mockResolvedValue([]);
    vi.mocked(notificationsApi.listNotifications).mockResolvedValue([]);
    vi.mocked(analyticsApi.getAnalytics).mockResolvedValue({
      workspaceId: "ws-1",
      generatedAt: "",
      statusCounts: [],
      byAssignee: [],
      sprintPoints: [],
      leadTime: { averageLeadTimeHours: null, sampleSize: 0 },
    });
  });

  it("redirects /task/:taskId to the task's canonical board+ticket URL", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);
    const task = {
      id: "task-1",
      title: "Write docs",
      workspaceId: "ws-1",
      columnId: "col-1",
      key: "TP-1",
      priority: "medium" as const,
      createdAt: "",
      updatedAt: "",
    };
    vi.mocked(api.getTask).mockResolvedValue(task);
    vi.mocked(api.getTaskByKey).mockResolvedValue(task);
    vi.mocked(api.getTaskBoard).mockResolvedValue({
      id: "board-1",
      workspaceId: "ws-1",
      name: "Main",
      type: "kanban",
      position: 0,
      createdAt: "",
      updatedAt: "",
    });
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
    ]);

    renderApp("/task/task-1");

    expect(await screen.findByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(screen.getByText("TP-1")).toBeInTheDocument();
  });

  it("redirects an unauthenticated visitor at / to /login", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: null,
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Log in to TeamPulse" })).toBeInTheDocument();
  });

  it("renders the Login page at /login", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: null,
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/login");

    expect(await screen.findByRole("heading", { name: "Log in to TeamPulse" })).toBeInTheDocument();
  });

  it("renders the app shell and board for an authenticated user at a board URL", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/workspace/AC/board/Main");

    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    await screen.findByRole("button", { name: "+ New task" });
  });

  it("renders a task's own page for an authenticated user at its ticket URL", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);
    const task = {
      id: "task-1",
      title: "Write docs",
      workspaceId: "ws-1",
      columnId: "col-1",
      key: "TP-1",
      priority: "medium" as const,
      createdAt: "",
      updatedAt: "",
    };
    vi.mocked(api.getTaskByKey).mockResolvedValue(task);
    vi.mocked(api.getTask).mockResolvedValue(task);

    renderApp("/workspace/AC/board/Main/ticket/TP-1");

    expect(await screen.findByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(screen.getByText("TP-1")).toBeInTheDocument();
  });

  it("renders the workspace overview page at its bare URL", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/workspace/AC");

    expect(await screen.findByRole("heading", { name: "Acme Corp" })).toBeInTheDocument();
  });

  it("renders a user's profile page at /profile/:name", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", createdAt: "2026-01-15T00:00:00.000Z" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(usersApi.listUsers).mockResolvedValue([
      {
        id: "1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        createdAt: "2026-01-15T00:00:00.000Z",
        role: "regular",
      },
    ]);

    renderApp("/profile/AdaLovelace");

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
  });

  it("renders the home page for an authenticated user at /, not a board redirect", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/");

    expect(await screen.findByRole("heading", { name: /Ada Lovelace/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ New task" })).not.toBeInTheDocument();
  });

  it("renders the admin panel for an admin at /admin", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/admin");

    expect(await screen.findByRole("heading", { name: "Admin panel" })).toBeInTheDocument();
  });

  it("redirects a non-admin away from /admin to the home page", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "regular" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/admin");

    expect(await screen.findByRole("heading", { name: /Ada Lovelace/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Admin panel" })).not.toBeInTheDocument();
  });

  it("renders the analytics page for an authenticated user at its workspace URL", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/workspace/AC/analytics");

    expect(await screen.findByRole("heading", { name: "Analytics" })).toBeInTheDocument();
  });

  it("renders the notifications page for any authenticated user at /notifications", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "regular" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/notifications");

    expect(await screen.findByRole("heading", { name: "Notifications" })).toBeInTheDocument();
  });
});

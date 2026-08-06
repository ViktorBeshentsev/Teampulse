import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as api from "./api/tasks";
import * as usersApi from "./api/users";
import * as workspacesApi from "./api/workspaces";
import * as boardsApi from "./api/boards";
import * as boardColumnsApi from "./api/board-columns";
import { useCurrentUser } from "./hooks/useAuth";

vi.mock("./api/tasks");
vi.mock("./api/users");
vi.mock("./api/workspaces");
vi.mock("./api/boards");
vi.mock("./api/board-columns");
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

    renderApp("/w/ws-1/b/board-1");

    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    await screen.findByRole("button", { name: "+ New task" });
  });

  it("redirects an authenticated user at / to their first workspace/board", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/");

    // Landing on the resolved board route renders its "+ New task" button —
    // proof the / -> /w/:workspaceId/b/:boardId redirect actually happened.
    await screen.findByRole("button", { name: "+ New task" });
  });
});

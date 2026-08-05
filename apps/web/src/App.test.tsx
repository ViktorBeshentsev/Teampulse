import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as api from "./api/tasks";
import * as usersApi from "./api/users";
import { useCurrentUser } from "./hooks/useAuth";

vi.mock("./api/tasks");
vi.mock("./api/users");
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

  it("renders the app shell and board for an authenticated user at /", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderApp("/");

    expect(screen.getByRole("link", { name: "Board" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Board" })).toBeInTheDocument();
    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    await screen.findByRole("button", { name: "+ New task" });
  });
});

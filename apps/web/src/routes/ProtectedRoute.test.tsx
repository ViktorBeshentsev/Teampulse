import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useNotifications } from "../hooks/useNotifications";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

vi.mock("../hooks/useNotifications", () => ({
  useNotifications: vi.fn(),
}));

vi.mock("../hooks/useInvitations", () => ({
  useAcceptInvitation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useDeferInvitation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<div>Login page</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<div>Protected content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    vi.mocked(useNotifications).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useNotifications>);
  });

  it("shows a spinner while loading", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/");

    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });

  it("redirects to /login when there is no user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: null,
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/");

    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("renders the outlet content when a user is present", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/");

    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });

  it("shows the invitation prompt alongside the outlet when there's an unprompted invitation", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada", email: "ada@example.com" },
      isLoading: false,
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useNotifications).mockReturnValue({
      data: [
        {
          id: "n-1",
          type: "workspace_invitation",
          createdAt: "",
          invitationId: "inv-1",
          workspaceId: "w-1",
          workspaceName: "TeamPulse",
          promptedAt: null,
        },
      ],
    } as unknown as ReturnType<typeof useNotifications>);

    renderAt("/");

    expect(screen.getByText("Protected content")).toBeInTheDocument();
    expect(screen.getByText("You've been invited")).toBeInTheDocument();
  });
});

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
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
});

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { showToast } from "../lib/toast";
import AdminRoute from "./AdminRoute";

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

vi.mock("../lib/toast", () => ({
  showToast: vi.fn(),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>Home page</div>} />
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<div>Admin content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminRoute", () => {
  beforeEach(() => {
    vi.mocked(showToast).mockReset();
  });

  it("redirects to / and shows a toast when the current user is a regular user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Bob", email: "bob@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/admin");

    expect(screen.getByText("Home page")).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith("Access denied — admin or moderator access required.");
  });

  it("redirects to / without a toast when there is no current user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/admin");

    expect(screen.getByText("Home page")).toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalled();
  });

  it("renders the outlet content for an admin", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Alice", email: "alice@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/admin");

    expect(screen.getByText("Admin content")).toBeInTheDocument();
  });

  it("renders the outlet content for a moderator", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Moe", email: "moe@example.com", role: "moderator" },
    } as ReturnType<typeof useCurrentUser>);

    renderAt("/admin");

    expect(screen.getByText("Admin content")).toBeInTheDocument();
  });
});

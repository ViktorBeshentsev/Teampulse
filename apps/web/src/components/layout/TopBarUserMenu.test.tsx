import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser, useLogout } from "../../hooks/useAuth";
import { useNotifications } from "../../hooks/useNotifications";
import TopBarUserMenu from "./TopBarUserMenu";

const mockNavigate = vi.fn();

vi.mock("../../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
  useLogout: vi.fn(),
}));

vi.mock("../../hooks/useNotifications", () => ({
  useNotifications: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderMenu() {
  return render(
    <MemoryRouter>
      <TopBarUserMenu />
    </MemoryRouter>,
  );
}

describe("TopBarUserMenu", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    mockNavigate.mockReset();
    vi.mocked(useLogout).mockReturnValue({
      mutate,
      isPending: false,
    } as unknown as ReturnType<typeof useLogout>);
    vi.mocked(useNotifications).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useNotifications>);
  });

  it("renders nothing when there is no current user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: null,
    } as ReturnType<typeof useCurrentUser>);

    const { container } = renderMenu();

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the current user's name", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);

    renderMenu();

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("AL")).toBeInTheDocument();
  });

  it("navigates to the user's profile page when the name/avatar is clicked", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "AL Ada Lovelace" }));

    expect(mockNavigate).toHaveBeenCalledWith("/profile/AdaLovelace");
  });

  it("renders an avatar image instead of initials when avatarUrl is set", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", avatarUrl: "/uploads/abc.png" },
    } as ReturnType<typeof useCurrentUser>);

    renderMenu();

    expect(screen.getByRole("img")).toHaveAttribute("src", "/uploads/abc.png");
    expect(screen.queryByText("AL")).not.toBeInTheDocument();
  });

  it("calls the logout mutation and navigates to /login on click", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    mutate.mockImplementation((_input, options) => {
      options?.onSuccess?.();
    });
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(mutate).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });

  it("shows an admin-panel link for an admin and navigates there on click", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Admin panel" }));

    expect(mockNavigate).toHaveBeenCalledWith("/admin");
  });

  it("hides the admin-panel link for a regular user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);

    renderMenu();

    expect(screen.queryByRole("button", { name: "Admin panel" })).not.toBeInTheDocument();
  });

  it("shows the admin-panel link for a moderator too", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "moderator" },
    } as ReturnType<typeof useCurrentUser>);

    renderMenu();

    expect(screen.getByRole("button", { name: "Admin panel" })).toBeInTheDocument();
  });

  it("navigates to /notifications when the bell is clicked", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Notifications" }));

    expect(mockNavigate).toHaveBeenCalledWith("/notifications");
  });

  it("shows no badge when there are no unread notifications", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useNotifications).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useNotifications>);

    renderMenu();

    expect(screen.getByRole("button", { name: "Notifications" }).querySelector("span")).not.toBeInTheDocument();
  });

  it("shows the unread count as a badge", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useNotifications).mockReturnValue({
      data: [{ id: "1" }, { id: "2" }, { id: "3" }],
    } as unknown as ReturnType<typeof useNotifications>);

    renderMenu();

    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("caps the badge at 99+ once the unread count passes 99", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useNotifications).mockReturnValue({
      data: Array.from({ length: 150 }, (_, i) => ({ id: String(i) })),
    } as unknown as ReturnType<typeof useNotifications>);

    renderMenu();

    expect(screen.getByText("99+")).toBeInTheDocument();
  });
});

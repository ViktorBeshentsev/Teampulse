import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "./AdminPage";
import { useCurrentUser } from "../hooks/useAuth";
import { useUpdateUserRole, useUsers } from "../hooks/useUsers";

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));
vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
  useUpdateUserRole: vi.fn(),
}));
// ManageWorkspaceAccessModal has its own dedicated test file — stubbed here
// (same convention TaskDetailPanel.test.tsx uses for CreateSubtaskModal) so
// this file stays focused on AdminPage's own list/gating logic.
vi.mock("../components/ManageWorkspaceAccessModal", () => ({
  default: ({ user, onClose }: { user: { name: string }; onClose: () => void }) => (
    <div>
      <p>Managing access for {user.name}</p>
      <button type="button" onClick={onClose}>
        Close stub
      </button>
    </div>
  ),
}));

const ADMIN = { id: "1", name: "Alice", email: "alice@example.com", role: "admin" };
const REGULAR = { id: "2", name: "Bob", email: "bob@example.com", role: "regular" };
const MODERATOR = { id: "3", name: "Moe", email: "moe@example.com", role: "moderator" };

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPage />
    </QueryClientProvider>,
  );
}

describe("AdminPage", () => {
  const updateUserRoleMutate = vi.fn();

  beforeEach(() => {
    updateUserRoleMutate.mockReset();
    vi.mocked(useUpdateUserRole).mockReturnValue({
      mutate: updateUserRoleMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateUserRole>);
    vi.mocked(useCurrentUser).mockReturnValue({ data: ADMIN } as ReturnType<typeof useCurrentUser>);
  });

  it("renders every user's name and email", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
  });

  it("shows an editable role select for a non-admin row, for an admin viewer", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getByRole("combobox", { name: "Role for Bob" })).toHaveValue("regular");
  });

  it("never shows an editable role select for an admin-role row, even to an admin viewer (including your own row)", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.queryByRole("combobox", { name: "Role for Alice" })).not.toBeInTheDocument();
    expect(screen.getByText("admin", { selector: "span" })).toBeInTheDocument();
  });

  it("changing a role calls useUpdateUserRole with the new value", async () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);
    const user = userEvent.setup();

    renderPage();
    await user.selectOptions(screen.getByRole("combobox", { name: "Role for Bob" }), "moderator");

    expect(updateUserRoleMutate).toHaveBeenCalledWith({ id: "2", input: { role: "moderator" } });
  });

  it("shows a loading message while users are loading", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getByText("Loading users…")).toBeInTheDocument();
  });

  it("shows an error message when users fail to load", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getByText("Failed to load users.")).toBeInTheDocument();
  });

  it("filters the user list by name, email, or id", async () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);
    const user = userEvent.setup();

    renderPage();
    await user.type(screen.getByLabelText("Search users"), "bob@example.com");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("matches a search query against a user's raw id", async () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);
    const user = userEvent.setup();

    renderPage();
    await user.type(screen.getByLabelText("Search users"), "2");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("hides admin users entirely from a moderator viewer", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ data: MODERATOR } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
  });

  it("shows a plain-text role (not a select) for a moderator viewer", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ data: MODERATOR } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useUsers).mockReturnValue({
      data: [REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.queryByRole("combobox", { name: "Role for Bob" })).not.toBeInTheDocument();
    expect(screen.getByText("regular")).toBeInTheDocument();
  });

  it("shows a 'Manage access' button for every non-admin row, for both admin and moderator viewers", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ data: MODERATOR } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useUsers).mockReturnValue({
      data: [REGULAR, MODERATOR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getAllByRole("button", { name: "Manage access" })).toHaveLength(2);
  });

  it("hides the 'Manage access' button for an admin row — admins already have access to everything", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);

    renderPage();

    expect(screen.getAllByRole("button", { name: "Manage access" })).toHaveLength(1);
  });

  it("opens the manage-access modal for the clicked user", async () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [ADMIN, REGULAR],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useUsers>);
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole("button", { name: "Manage access" }));

    expect(screen.getByText("Managing access for Bob")).toBeInTheDocument();
  });
});

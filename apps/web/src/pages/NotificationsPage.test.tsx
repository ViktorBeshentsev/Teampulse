import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAcceptInvitation } from "../hooks/useInvitations";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "../hooks/useNotifications";
import NotificationsPage from "./NotificationsPage";

vi.mock("../hooks/useNotifications", () => ({
  useNotifications: vi.fn(),
  useMarkNotificationRead: vi.fn(),
  useMarkAllNotificationsRead: vi.fn(),
}));
vi.mock("../hooks/useInvitations", () => ({
  useAcceptInvitation: vi.fn(),
}));

const INVITATION_NOTIFICATION = {
  id: "n-1",
  type: "workspace_invitation" as const,
  createdAt: "",
  invitationId: "inv-1",
  workspaceId: "w-1",
  workspaceName: "TeamPulse",
  invitedByName: "Alice",
  promptedAt: "2026-01-01T00:00:00.000Z",
};

const TASK_NOTIFICATION = {
  id: "n-2",
  type: "task_assigned" as const,
  createdAt: "",
  taskId: "t-1",
  taskKey: "TP-1",
  taskTitle: "Write docs",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <NotificationsPage />
    </MemoryRouter>,
  );
}

describe("NotificationsPage", () => {
  const acceptMutate = vi.fn();
  const markReadMutate = vi.fn();
  const markAllReadMutate = vi.fn();

  beforeEach(() => {
    acceptMutate.mockReset();
    markReadMutate.mockReset();
    markAllReadMutate.mockReset();
    vi.mocked(useAcceptInvitation).mockReturnValue({
      mutate: acceptMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAcceptInvitation>);
    vi.mocked(useMarkNotificationRead).mockReturnValue({
      mutate: markReadMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useMarkNotificationRead>);
    vi.mocked(useMarkAllNotificationsRead).mockReturnValue({
      mutate: markAllReadMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useMarkAllNotificationsRead>);
  });

  it("shows an empty state when there are no notifications", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useNotifications>);

    renderPage();

    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark all as read" })).not.toBeInTheDocument();
  });

  it("shows a loading message while loading", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    } as unknown as ReturnType<typeof useNotifications>);

    renderPage();

    expect(screen.getByText("Loading notifications…")).toBeInTheDocument();
  });

  it("shows an error message on failure", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as unknown as ReturnType<typeof useNotifications>);

    renderPage();

    expect(screen.getByText("Failed to load notifications.")).toBeInTheDocument();
  });

  it("renders an invitation row with Accept and Dismiss actions", async () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [INVITATION_NOTIFICATION],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useNotifications>);
    const user = userEvent.setup();

    renderPage();
    expect(screen.getByText(/Invited to/)).toBeInTheDocument();
    expect(screen.getByText("TeamPulse")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Accept" }));
    expect(acceptMutate).toHaveBeenCalledWith("inv-1");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(markReadMutate).toHaveBeenCalledWith("n-1");
  });

  it("renders a task-assignment row linking to the task's redirect page", async () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [TASK_NOTIFICATION],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useNotifications>);
    const user = userEvent.setup();

    renderPage();
    const link = screen.getByRole("link", { name: /TP-1/ });
    expect(link).toHaveAttribute("href", "/task/t-1");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(markReadMutate).toHaveBeenCalledWith("n-2");
  });

  it("calls markAllRead when 'Mark all as read' is clicked", async () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [TASK_NOTIFICATION],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useNotifications>);
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));

    expect(markAllReadMutate).toHaveBeenCalled();
  });
});

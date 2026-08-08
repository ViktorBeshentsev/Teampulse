import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useNotifications } from "../hooks/useNotifications";
import InvitationPromptGate from "./InvitationPromptGate";

vi.mock("../hooks/useNotifications", () => ({
  useNotifications: vi.fn(),
}));

vi.mock("../hooks/useInvitations", () => ({
  useAcceptInvitation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useDeferInvitation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

const UNPROMPTED_INVITATION = {
  id: "n-1",
  type: "workspace_invitation" as const,
  createdAt: "",
  invitationId: "inv-1",
  workspaceId: "w-1",
  workspaceName: "TeamPulse",
  promptedAt: null,
};

describe("InvitationPromptGate", () => {
  it("renders nothing when there are no notifications", () => {
    vi.mocked(useNotifications).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useNotifications>);

    const { container } = render(<InvitationPromptGate />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the only invitation has already been prompted", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [{ ...UNPROMPTED_INVITATION, promptedAt: "2026-01-01T00:00:00.000Z" }],
    } as unknown as ReturnType<typeof useNotifications>);

    const { container } = render(<InvitationPromptGate />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a task_assigned notification", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [
        { id: "n-2", type: "task_assigned", createdAt: "", taskId: "t-1", taskKey: "TP-1", taskTitle: "Write docs" },
      ],
    } as unknown as ReturnType<typeof useNotifications>);

    const { container } = render(<InvitationPromptGate />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the prompt for the first unprompted invitation", () => {
    vi.mocked(useNotifications).mockReturnValue({
      data: [UNPROMPTED_INVITATION],
    } as unknown as ReturnType<typeof useNotifications>);

    render(<InvitationPromptGate />);

    expect(screen.getByText("You've been invited")).toBeInTheDocument();
    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
  });
});

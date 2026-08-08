import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAcceptInvitation, useDeferInvitation } from "../hooks/useInvitations";
import InvitationPromptModal from "./InvitationPromptModal";

vi.mock("../hooks/useInvitations", () => ({
  useAcceptInvitation: vi.fn(),
  useDeferInvitation: vi.fn(),
}));

const NOTIFICATION = {
  id: "n-1",
  type: "workspace_invitation" as const,
  createdAt: "",
  invitationId: "inv-1",
  workspaceId: "w-1",
  workspaceName: "TeamPulse",
  invitedByName: "Alice",
  promptedAt: null,
};

describe("InvitationPromptModal", () => {
  const acceptMutate = vi.fn();
  const deferMutate = vi.fn();

  beforeEach(() => {
    acceptMutate.mockReset();
    deferMutate.mockReset();
    vi.mocked(useAcceptInvitation).mockReturnValue({
      mutate: acceptMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAcceptInvitation>);
    vi.mocked(useDeferInvitation).mockReturnValue({
      mutate: deferMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useDeferInvitation>);
  });

  it("shows who invited the user and to which workspace", () => {
    render(<InvitationPromptModal notification={NOTIFICATION} />);

    expect(screen.getByText("You've been invited")).toBeInTheDocument();
    expect(screen.getByText(/Alice invited you/)).toBeInTheDocument();
    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
  });

  it("falls back to a generic message when there's no inviter name", () => {
    render(<InvitationPromptModal notification={{ ...NOTIFICATION, invitedByName: undefined }} />);

    expect(screen.getByText(/You were invited/)).toBeInTheDocument();
  });

  it("accepts the invitation when Accept is clicked", async () => {
    const user = userEvent.setup();
    render(<InvitationPromptModal notification={NOTIFICATION} />);

    await user.click(screen.getByRole("button", { name: "Accept" }));

    expect(acceptMutate).toHaveBeenCalledWith("inv-1");
  });

  it("defers the invitation when Not now is clicked", async () => {
    const user = userEvent.setup();
    render(<InvitationPromptModal notification={NOTIFICATION} />);

    await user.click(screen.getByRole("button", { name: "Not now" }));

    expect(deferMutate).toHaveBeenCalledWith("inv-1");
  });

  it("disables both buttons while a mutation is pending", () => {
    vi.mocked(useAcceptInvitation).mockReturnValue({
      mutate: acceptMutate,
      isPending: true,
    } as unknown as ReturnType<typeof useAcceptInvitation>);

    render(<InvitationPromptModal notification={NOTIFICATION} />);

    expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled();
  });
});

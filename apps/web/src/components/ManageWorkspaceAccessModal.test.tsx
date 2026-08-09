import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useInviteToWorkspace, useRevokeWorkspaceAccess, useUserWorkspaces } from "../hooks/useInvitations";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { showToast } from "../lib/toast";
import ManageWorkspaceAccessModal from "./ManageWorkspaceAccessModal";

vi.mock("../hooks/useInvitations", () => ({
  useInviteToWorkspace: vi.fn(),
  useRevokeWorkspaceAccess: vi.fn(),
  useUserWorkspaces: vi.fn(),
}));
vi.mock("../hooks/useWorkspaces", () => ({
  useWorkspaces: vi.fn(),
}));
vi.mock("../lib/toast", () => ({
  showToast: vi.fn(),
}));

const USER = { id: "u-1", name: "Bob", email: "bob@example.com", createdAt: "", role: "regular" as const };
const WORKSPACE_A = { id: "w-1", name: "TeamPulse", key: "TP", createdAt: "", updatedAt: "" };
const WORKSPACE_B = { id: "w-2", name: "Marketing", key: "MKT", createdAt: "", updatedAt: "" };

describe("ManageWorkspaceAccessModal", () => {
  const inviteMutateAsync = vi.fn();
  const revokeMutate = vi.fn();

  beforeEach(() => {
    inviteMutateAsync.mockReset();
    revokeMutate.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(useInviteToWorkspace).mockReturnValue({
      mutateAsync: inviteMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useInviteToWorkspace>);
    vi.mocked(useRevokeWorkspaceAccess).mockReturnValue({
      mutate: revokeMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useRevokeWorkspaceAccess>);
    vi.mocked(useWorkspaces).mockReturnValue({
      data: [WORKSPACE_A, WORKSPACE_B],
      isLoading: false,
    } as unknown as ReturnType<typeof useWorkspaces>);
    vi.mocked(useUserWorkspaces).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof useUserWorkspaces>);
  });

  it("shows a checkbox for a workspace the user isn't a member of", () => {
    render(<ManageWorkspaceAccessModal user={USER} onClose={() => {}} />);

    expect(screen.getByRole("checkbox", { name: "TeamPulse" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Marketing" })).toBeInTheDocument();
  });

  it("shows a Member badge and Revoke button instead of a checkbox for a workspace the user is already in", () => {
    vi.mocked(useUserWorkspaces).mockReturnValue({
      data: [WORKSPACE_A],
      isLoading: false,
    } as unknown as ReturnType<typeof useUserWorkspaces>);

    render(<ManageWorkspaceAccessModal user={USER} onClose={() => {}} />);

    expect(screen.queryByRole("checkbox", { name: "TeamPulse" })).not.toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revoke" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Marketing" })).toBeInTheDocument();
  });

  it("disables 'Send invites' until at least one workspace is checked", async () => {
    const user = userEvent.setup();
    render(<ManageWorkspaceAccessModal user={USER} onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Send invites" })).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "TeamPulse" }));

    expect(screen.getByRole("button", { name: "Send invites" })).not.toBeDisabled();
  });

  it("sends one invite per checked workspace, then closes and shows a success toast", async () => {
    inviteMutateAsync.mockResolvedValue(undefined);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ManageWorkspaceAccessModal user={USER} onClose={onClose} />);

    await user.click(screen.getByRole("checkbox", { name: "TeamPulse" }));
    await user.click(screen.getByRole("checkbox", { name: "Marketing" }));
    await user.click(screen.getByRole("button", { name: "Send invites" }));

    expect(inviteMutateAsync).toHaveBeenCalledWith({ workspaceId: "w-1", input: { userId: "u-1" } });
    expect(inviteMutateAsync).toHaveBeenCalledWith({ workspaceId: "w-2", input: { userId: "u-1" } });
    expect(showToast).toHaveBeenCalledWith("Invites sent successfully.");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a per-workspace error without blocking the other invites, and keeps the modal open", async () => {
    inviteMutateAsync.mockImplementation((args: { workspaceId: string }) =>
      args.workspaceId === "w-1" ? Promise.reject(new Error("409")) : Promise.resolve(undefined),
    );
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ManageWorkspaceAccessModal user={USER} onClose={onClose} />);

    await user.click(screen.getByRole("checkbox", { name: "TeamPulse" }));
    await user.click(screen.getByRole("checkbox", { name: "Marketing" }));
    await user.click(screen.getByRole("button", { name: "Send invites" }));

    expect(inviteMutateAsync).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Already a member, or already invited.")).toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls the revoke mutation with the workspace and user id", async () => {
    vi.mocked(useUserWorkspaces).mockReturnValue({
      data: [WORKSPACE_A],
      isLoading: false,
    } as unknown as ReturnType<typeof useUserWorkspaces>);
    const user = userEvent.setup();
    render(<ManageWorkspaceAccessModal user={USER} onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "Revoke" }));

    expect(revokeMutate).toHaveBeenCalledWith({ workspaceId: "w-1", userId: "u-1" });
  });

  it("calls onClose when Close is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ManageWorkspaceAccessModal user={USER} onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("shows a loading message while workspaces are loading", () => {
    vi.mocked(useWorkspaces).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof useWorkspaces>);

    render(<ManageWorkspaceAccessModal user={USER} onClose={() => {}} />);

    expect(screen.getByText("Loading workspaces…")).toBeInTheDocument();
  });
});

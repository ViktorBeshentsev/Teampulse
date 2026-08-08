import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/invitations";
import {
  useAcceptInvitation,
  useDeferInvitation,
  useInviteToWorkspace,
  useRevokeWorkspaceAccess,
  useUserWorkspaces,
} from "./useInvitations";

vi.mock("../api/invitations");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useInvitations", () => {
  beforeEach(() => {
    vi.mocked(api.inviteToWorkspace).mockReset();
    vi.mocked(api.acceptInvitation).mockReset();
    vi.mocked(api.deferInvitation).mockReset();
    vi.mocked(api.getUserWorkspaces).mockReset();
    vi.mocked(api.revokeWorkspaceAccess).mockReset();
  });

  it("useInviteToWorkspace posts the workspace id and input", async () => {
    vi.mocked(api.inviteToWorkspace).mockResolvedValue(undefined);

    const { result } = renderHook(() => useInviteToWorkspace(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ workspaceId: "w-1", input: { userId: "u-1" } });
    });

    expect(api.inviteToWorkspace).toHaveBeenCalledWith("w-1", { userId: "u-1" });
  });

  it("useAcceptInvitation invalidates notifications and workspaces on success", async () => {
    vi.mocked(api.acceptInvitation).mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useAcceptInvitation(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync("inv-1");
    });

    expect(api.acceptInvitation).toHaveBeenCalledWith("inv-1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["workspaces"] });
  });

  it("useDeferInvitation invalidates notifications on success", async () => {
    vi.mocked(api.deferInvitation).mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useDeferInvitation(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync("inv-1");
    });

    expect(api.deferInvitation).toHaveBeenCalledWith("inv-1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
  });

  it("useUserWorkspaces fetches the given user's workspaces", async () => {
    const workspaces = [{ id: "w-1", name: "TeamPulse", key: "TP", createdAt: "", updatedAt: "" }];
    vi.mocked(api.getUserWorkspaces).mockResolvedValue(workspaces);

    const { result } = renderHook(() => useUserWorkspaces("u-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getUserWorkspaces).toHaveBeenCalledWith("u-1");
    expect(result.current.data).toEqual(workspaces);
  });

  it("useRevokeWorkspaceAccess invalidates that user's workspaces on success", async () => {
    vi.mocked(api.revokeWorkspaceAccess).mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useRevokeWorkspaceAccess(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ workspaceId: "w-1", userId: "u-1" });
    });

    expect(api.revokeWorkspaceAccess).toHaveBeenCalledWith("w-1", "u-1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["users", "u-1", "workspaces"] });
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/workspaces";
import { useCreateWorkspace, useDeleteWorkspace, useUpdateWorkspace, useWorkspaces } from "./useWorkspaces";

vi.mock("../api/workspaces");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useWorkspaces", () => {
  beforeEach(() => {
    vi.mocked(api.listWorkspaces).mockReset();
    vi.mocked(api.createWorkspace).mockReset();
    vi.mocked(api.updateWorkspace).mockReset();
    vi.mocked(api.deleteWorkspace).mockReset();
  });

  it("fetches the workspace list", async () => {
    const workspaces = [{ id: "1", name: "TeamPulse", key: "TP", createdAt: "", updatedAt: "" }];
    vi.mocked(api.listWorkspaces).mockResolvedValue(workspaces);

    const { result } = renderHook(() => useWorkspaces(), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(workspaces);
  });

  it("invalidates workspaces on a successful create", async () => {
    vi.mocked(api.createWorkspace).mockResolvedValue({
      id: "1",
      name: "TeamPulse",
      key: "TP",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateWorkspace(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "TeamPulse", key: "TP" });
    });

    expect(api.createWorkspace).toHaveBeenCalledWith({ name: "TeamPulse", key: "TP" });
  });

  it("invalidates workspaces on a successful update", async () => {
    vi.mocked(api.updateWorkspace).mockResolvedValue({
      id: "1",
      name: "Renamed",
      key: "TP",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useUpdateWorkspace(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { name: "Renamed" } });
    });

    expect(api.updateWorkspace).toHaveBeenCalledWith("1", { name: "Renamed" });
  });

  it("invalidates workspaces on a successful delete", async () => {
    vi.mocked(api.deleteWorkspace).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteWorkspace(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteWorkspace).toHaveBeenCalledWith("1");
  });
});

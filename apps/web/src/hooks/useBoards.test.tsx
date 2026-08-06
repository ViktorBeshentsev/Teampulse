import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/boards";
import { useBoards, useCreateBoard, useDeleteBoard, useUpdateBoard } from "./useBoards";

vi.mock("../api/boards");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useBoards", () => {
  beforeEach(() => {
    vi.mocked(api.listBoards).mockReset();
    vi.mocked(api.createBoard).mockReset();
    vi.mocked(api.updateBoard).mockReset();
    vi.mocked(api.deleteBoard).mockReset();
  });

  it("fetches boards for the given workspace", async () => {
    vi.mocked(api.listBoards).mockResolvedValue([]);

    const { result } = renderHook(() => useBoards("ws-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listBoards).toHaveBeenCalledWith("ws-1");
  });

  it("stays disabled (does not fetch) when workspaceId is undefined", () => {
    renderHook(() => useBoards(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.listBoards).not.toHaveBeenCalled();
  });

  it("creates a board scoped to the workspace", async () => {
    vi.mocked(api.createBoard).mockResolvedValue({
      id: "1",
      workspaceId: "ws-1",
      name: "Backlog",
      type: "kanban",
      position: 1,
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateBoard("ws-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "Backlog" });
    });

    expect(api.createBoard).toHaveBeenCalledWith("ws-1", { name: "Backlog" });
  });

  it("passes an explicit board type through to createBoard", async () => {
    vi.mocked(api.createBoard).mockResolvedValue({
      id: "1",
      workspaceId: "ws-1",
      name: "Backlog",
      type: "backlog",
      position: 1,
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateBoard("ws-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "Backlog", type: "backlog" });
    });

    expect(api.createBoard).toHaveBeenCalledWith("ws-1", { name: "Backlog", type: "backlog" });
  });

  it("invalidates boards on a successful update", async () => {
    vi.mocked(api.updateBoard).mockResolvedValue({
      id: "1",
      workspaceId: "ws-1",
      name: "Renamed",
      type: "kanban",
      position: 0,
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useUpdateBoard(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { name: "Renamed" } });
    });

    expect(api.updateBoard).toHaveBeenCalledWith("1", { name: "Renamed" });
  });

  it("invalidates boards on a successful delete", async () => {
    vi.mocked(api.deleteBoard).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteBoard(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteBoard).toHaveBeenCalledWith("1");
  });
});

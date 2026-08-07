import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as workspacesApi from "../api/workspaces";
import * as boardsApi from "../api/boards";
import { useResolvedBoard } from "./useResolvedBoard";

vi.mock("../api/workspaces");
vi.mock("../api/boards");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

const WORKSPACE = { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" };
const BOARD = {
  id: "board-1",
  workspaceId: "ws-1",
  name: "Main",
  type: "kanban" as const,
  position: 0,
  createdAt: "",
  updatedAt: "",
};

describe("useResolvedBoard", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockReset();
    vi.mocked(boardsApi.listBoards).mockReset();
  });

  it("resolves the workspace and board matching the given key/name", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([BOARD]);

    const { result } = renderHook(() => useResolvedBoard("TP", "Main"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.workspace).toEqual(WORKSPACE);
    expect(result.current.board).toEqual(BOARD);
    expect(result.current.isError).toBe(false);
    expect(boardsApi.listBoards).toHaveBeenCalledWith("ws-1");
  });

  it("reports an error once loaded when the workspace key doesn't match anything", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);

    const { result } = renderHook(() => useResolvedBoard("NOPE", "Main"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.workspace).toBeUndefined();
    expect(result.current.board).toBeUndefined();
    expect(result.current.isError).toBe(true);
    // No matching workspace means no board list is ever fetched.
    expect(boardsApi.listBoards).not.toHaveBeenCalled();
  });

  it("reports an error once loaded when the board name doesn't match anything in the resolved workspace", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([BOARD]);

    const { result } = renderHook(() => useResolvedBoard("TP", "Nope"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.workspace).toEqual(WORKSPACE);
    expect(result.current.board).toBeUndefined();
    expect(result.current.isError).toBe(true);
  });

  it("is loading while the workspace list hasn't resolved yet", () => {
    vi.mocked(workspacesApi.listWorkspaces).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useResolvedBoard("TP", "Main"), { wrapper: createWrapper() });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.isError).toBe(false);
  });
});

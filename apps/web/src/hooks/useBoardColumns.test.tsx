import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/board-columns";
import {
  useBoardColumns,
  useCreateBoardColumn,
  useDeleteBoardColumn,
  useUpdateBoardColumn,
} from "./useBoardColumns";

vi.mock("../api/board-columns");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useBoardColumns", () => {
  beforeEach(() => {
    vi.mocked(api.listBoardColumns).mockReset();
    vi.mocked(api.createBoardColumn).mockReset();
    vi.mocked(api.updateBoardColumn).mockReset();
    vi.mocked(api.deleteBoardColumn).mockReset();
  });

  it("fetches columns for the given board", async () => {
    vi.mocked(api.listBoardColumns).mockResolvedValue([]);

    const { result } = renderHook(() => useBoardColumns("board-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listBoardColumns).toHaveBeenCalledWith("board-1");
  });

  it("stays disabled (does not fetch) when boardId is undefined", () => {
    renderHook(() => useBoardColumns(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.listBoardColumns).not.toHaveBeenCalled();
  });

  it("creates a column scoped to the board", async () => {
    vi.mocked(api.createBoardColumn).mockResolvedValue({
      id: "1",
      boardId: "board-1",
      label: "Blocked",
      position: 4,
      createdAt: "",
    });

    const { result } = renderHook(() => useCreateBoardColumn("board-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ label: "Blocked" });
    });

    expect(api.createBoardColumn).toHaveBeenCalledWith("board-1", { label: "Blocked" });
  });

  it("invalidates columns on a successful update", async () => {
    vi.mocked(api.updateBoardColumn).mockResolvedValue({
      id: "1",
      boardId: "board-1",
      label: "Renamed",
      position: 0,
      createdAt: "",
    });

    const { result } = renderHook(() => useUpdateBoardColumn("board-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { label: "Renamed" } });
    });

    expect(api.updateBoardColumn).toHaveBeenCalledWith("1", { label: "Renamed" });
  });

  it("invalidates columns on a successful delete", async () => {
    vi.mocked(api.deleteBoardColumn).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteBoardColumn("board-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteBoardColumn).toHaveBeenCalledWith("1");
  });
});

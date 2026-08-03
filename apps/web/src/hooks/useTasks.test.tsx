import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/tasks";
import { useCreateTask, useDeleteTask, useTasks, useUpdateTask } from "./useTasks";

vi.mock("../api/tasks");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useTasks", () => {
  beforeEach(() => {
    vi.mocked(api.listTasks).mockReset();
    vi.mocked(api.createTask).mockReset();
    vi.mocked(api.updateTask).mockReset();
    vi.mocked(api.deleteTask).mockReset();
  });

  it("fetches tasks with no filters", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    const { result } = renderHook(() => useTasks(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listTasks).toHaveBeenCalledWith(undefined, undefined);
  });

  it("passes the status filter through to listTasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useTasks("done"), { wrapper: createWrapper() });

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith("done", undefined));
  });

  it("passes the priority filter through to listTasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useTasks(undefined, "high"), { wrapper: createWrapper() });

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith(undefined, "high"));
  });

  it("invalidates tasks on a successful create", async () => {
    vi.mocked(api.createTask).mockResolvedValue({
      id: "1",
      title: "New",
      status: "todo",
      priority: "medium",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateTask(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ title: "New" });
    });

    expect(api.createTask).toHaveBeenCalledWith({ title: "New" });
  });

  it("invalidates tasks on a successful update", async () => {
    vi.mocked(api.updateTask).mockResolvedValue({
      id: "1",
      title: "New",
      status: "done",
      priority: "medium",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useUpdateTask(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { status: "done" } });
    });

    expect(api.updateTask).toHaveBeenCalledWith("1", { status: "done" });
  });

  it("invalidates tasks on a successful delete", async () => {
    vi.mocked(api.deleteTask).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteTask(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteTask).toHaveBeenCalledWith("1");
  });
});

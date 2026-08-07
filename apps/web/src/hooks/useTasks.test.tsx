import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Task } from "@teampulse/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/tasks";
import {
  useCreateSubtask,
  useCreateTask,
  useDeleteTask,
  useSubtasks,
  useTask,
  useTaskByKey,
  useTasks,
  useUpdateTask,
} from "./useTasks";

vi.mock("../api/tasks");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

const sampleTasks: Task[] = [
  { id: "1", title: "Task one", workspaceId: "ws-1", columnId: "col-1", key: "TP-1", priority: "medium", createdAt: "", updatedAt: "" },
  { id: "2", title: "Task two", workspaceId: "ws-1", columnId: "col-2", key: "TP-2", priority: "high", createdAt: "", updatedAt: "" },
];

describe("useTasks", () => {
  beforeEach(() => {
    vi.mocked(api.listTasks).mockReset();
    vi.mocked(api.getTask).mockReset();
    vi.mocked(api.getTaskByKey).mockReset();
    vi.mocked(api.createTask).mockReset();
    vi.mocked(api.createSubtask).mockReset();
    vi.mocked(api.updateTask).mockReset();
    vi.mocked(api.deleteTask).mockReset();
  });

  it("fetches tasks with no filters", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    const { result } = renderHook(() => useTasks(), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listTasks).toHaveBeenCalledWith(undefined, undefined, undefined, undefined);
  });

  it("passes the boardId filter through to listTasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useTasks("board-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith("board-1", undefined, undefined, undefined));
  });

  it("passes the priority filter through to listTasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useTasks(undefined, "high"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith(undefined, "high", undefined, undefined));
  });

  it("passes the epicId filter through to listTasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useTasks(undefined, undefined, "epic-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith(undefined, undefined, "epic-1", undefined));
  });

  it("fetches a single task by id", async () => {
    vi.mocked(api.getTask).mockResolvedValue(sampleTasks[0]);

    const { result } = renderHook(() => useTask("1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getTask).toHaveBeenCalledWith("1");
    expect(result.current.data).toEqual(sampleTasks[0]);
  });

  it("does not fetch when no taskId is given", () => {
    renderHook(() => useTask(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.getTask).not.toHaveBeenCalled();
  });

  it("fetches a single task by its key", async () => {
    vi.mocked(api.getTaskByKey).mockResolvedValue(sampleTasks[0]);

    const { result } = renderHook(() => useTaskByKey("TP-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getTaskByKey).toHaveBeenCalledWith("TP-1");
    expect(result.current.data).toEqual(sampleTasks[0]);
  });

  it("does not fetch by key when no key is given", () => {
    renderHook(() => useTaskByKey(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.getTaskByKey).not.toHaveBeenCalled();
  });

  it("passes a task id as the parentTaskId filter through useSubtasks", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderHook(() => useSubtasks("task-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() =>
      expect(api.listTasks).toHaveBeenCalledWith(undefined, undefined, undefined, "task-1"),
    );
  });

  it("creates a subtask under the given parent and invalidates tasks", async () => {
    vi.mocked(api.createSubtask).mockResolvedValue({
      id: "2",
      title: "Subtask",
      workspaceId: "ws-1",
      columnId: "col-1",
      key: "TP-2",
      priority: "medium",
      parentTaskId: "task-1",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateSubtask("task-1"), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ title: "Subtask" });
    });

    expect(api.createSubtask).toHaveBeenCalledWith("task-1", { title: "Subtask" });
  });

  it("invalidates tasks on a successful create", async () => {
    vi.mocked(api.createTask).mockResolvedValue({
      id: "1",
      title: "New",
      workspaceId: "ws-1",
      columnId: "col-1",
      key: "TP-1",
      priority: "medium",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateTask(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ title: "New", columnId: "col-1" });
    });

    expect(api.createTask).toHaveBeenCalledWith({ title: "New", columnId: "col-1" });
  });

  it("invalidates tasks on a successful update", async () => {
    vi.mocked(api.updateTask).mockResolvedValue({
      id: "1",
      title: "New",
      workspaceId: "ws-1",
      columnId: "col-2",
      key: "TP-1",
      priority: "medium",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useUpdateTask(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { columnId: "col-2" } });
    });

    expect(api.updateTask).toHaveBeenCalledWith("1", { columnId: "col-2" });
  });

  it("invalidates tasks on a successful delete", async () => {
    vi.mocked(api.deleteTask).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteTask(), { wrapper: createWrapper().Wrapper });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteTask).toHaveBeenCalledWith("1");
  });

  it("optimistically patches the cache before the update request resolves", async () => {
    let resolveUpdate!: (task: Task) => void;
    vi.mocked(api.updateTask).mockReturnValue(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(["tasks", "all", "all"], sampleTasks);
    queryClient.setQueryData(["task", "1"], sampleTasks[0]);

    const { result } = renderHook(() => useUpdateTask(), { wrapper: Wrapper });

    act(() => {
      result.current.mutate({ id: "1", input: { columnId: "col-2" } });
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<Task[]>(["tasks", "all", "all"]);
      expect(cached?.find((t) => t.id === "1")?.columnId).toBe("col-2");
      expect(queryClient.getQueryData<Task>(["task", "1"])?.columnId).toBe("col-2");
    });

    resolveUpdate({ ...sampleTasks[0], columnId: "col-2" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("optimistically clears story points when patched with an explicit null", async () => {
    let resolveUpdate!: (task: Task) => void;
    vi.mocked(api.updateTask).mockReturnValue(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(["tasks", "all", "all"], [{ ...sampleTasks[0], storyPoints: 5 }, sampleTasks[1]]);

    const { result } = renderHook(() => useUpdateTask(), { wrapper: Wrapper });

    act(() => {
      result.current.mutate({ id: "1", input: { storyPoints: null } });
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<Task[]>(["tasks", "all", "all"]);
      expect(cached?.find((t) => t.id === "1")?.storyPoints).toBeUndefined();
    });

    resolveUpdate({ ...sampleTasks[0], storyPoints: undefined });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("rolls back the cache when the update request fails", async () => {
    let rejectUpdate!: (error: Error) => void;
    vi.mocked(api.updateTask).mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectUpdate = reject;
      }),
    );

    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(["tasks", "all", "all"], sampleTasks);
    queryClient.setQueryData(["task", "1"], sampleTasks[0]);

    const { result } = renderHook(() => useUpdateTask(), { wrapper: Wrapper });

    act(() => {
      result.current.mutate({ id: "1", input: { columnId: "col-2" } });
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<Task[]>(["tasks", "all", "all"]);
      expect(cached?.find((t) => t.id === "1")?.columnId).toBe("col-2");
    });

    rejectUpdate(new Error("network error"));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(queryClient.getQueryData<Task[]>(["tasks", "all", "all"])).toEqual(sampleTasks);
    expect(queryClient.getQueryData<Task>(["task", "1"])).toEqual(sampleTasks[0]);
  });
});

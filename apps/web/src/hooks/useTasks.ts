import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateSubtaskInput, CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from "@teampulse/shared";
import {
  createSubtask,
  createTask,
  deleteTask,
  getMyTickets,
  getTask,
  getTaskBoard,
  getTaskByKey,
  listTasks,
  updateTask,
} from "../api/tasks";

const tasksKey = (boardId?: string, priority?: TaskPriority, epicId?: string, parentTaskId?: string) =>
  ["tasks", boardId ?? "all", priority ?? "all", epicId ?? "all", parentTaskId ?? "all"] as const;

// Deliberately not nested under "tasks" — useUpdateTask's optimistic patch
// matches every ["tasks", ...] query as a Task[] and .map()s over it; a
// single-task cache entry holding a plain Task would break that.
const taskKey = (id: string) => ["task", id] as const;

// input.storyPoints/assigneeId/epicId: undefined means "not part of this
// patch" (keep t's value via spread); explicit null means "clear it" —
// normalize to undefined so the optimistic Task stays type-correct.
function applyPatch(t: Task, input: UpdateTaskInput): Task {
  return {
    ...t,
    ...input,
    storyPoints: input.storyPoints === null ? undefined : (input.storyPoints ?? t.storyPoints),
    assigneeId: input.assigneeId === null ? undefined : (input.assigneeId ?? t.assigneeId),
    epicId: input.epicId === null ? undefined : (input.epicId ?? t.epicId),
  };
}

export function useTasks(boardId?: string, priority?: TaskPriority, epicId?: string, parentTaskId?: string) {
  return useQuery({
    queryKey: tasksKey(boardId, priority, epicId, parentTaskId),
    queryFn: () => listTasks(boardId, priority, epicId, parentTaskId),
  });
}

// A task's subtasks — sharing the ["tasks", ...] cache prefix (not its own
// top-level key) so useUpdateTask's optimistic patch keeps this list in sync
// when a subtask's own fields (assignee, priority, status, ...) change.
export function useSubtasks(taskId?: string) {
  return useTasks(undefined, undefined, undefined, taskId);
}

export function useTask(taskId?: string) {
  return useQuery({
    queryKey: taskKey(taskId ?? ""),
    queryFn: () => getTask(taskId!),
    enabled: Boolean(taskId),
  });
}

// A one-time "resolve a ticket key (e.g. "TP-1") to its task" lookup, used to
// turn a human-readable URL segment into a real id — deliberately its own
// top-level query key, not participating in useUpdateTask's cache-patching
// below. Once a page has the resolved id, it switches to useTask(id) for the
// actual optimistically-updated render/edit.
export function useTaskByKey(key?: string) {
  return useQuery({
    queryKey: ["taskByKey", key ?? ""],
    queryFn: () => getTaskByKey(key!),
    enabled: Boolean(key),
  });
}

// Resolves a task's Board without already knowing it — used by the generic
// /task/:taskId redirect page (TaskRedirectPage) to build the canonical
// board+ticket URL from just a task id.
export function useTaskBoard(taskId?: string) {
  return useQuery({
    queryKey: ["taskBoard", taskId ?? ""],
    queryFn: () => getTaskBoard(taskId!),
    enabled: Boolean(taskId),
  });
}

// The home page's "my tickets" list. Deliberately not nested under "tasks"
// — same reasoning as taskKey above: useUpdateTask's optimistic patch
// matches every ["tasks", ...] query as a Task[] and .map()s over it, but
// each entry here is a MyTicket ({ task, board, workspace, sprint }), not a
// plain Task.
export function useMyTickets() {
  return useQuery({
    queryKey: ["myTickets"],
    queryFn: getMyTickets,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => createTask(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useCreateSubtask(parentTaskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSubtaskInput) => createSubtask(parentTaskId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) => updateTask(id, input),
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: ["tasks"] });
      await queryClient.cancelQueries({ queryKey: taskKey(id) });
      const previousLists = queryClient.getQueriesData<Task[]>({ queryKey: ["tasks"] });
      const previousDetail = queryClient.getQueryData<Task>(taskKey(id));
      queryClient.setQueriesData<Task[]>({ queryKey: ["tasks"] }, (old) =>
        old?.map((t) => (t.id === id ? applyPatch(t, input) : t)),
      );
      queryClient.setQueryData<Task>(taskKey(id), (old) => old && applyPatch(old, input));
      return { previousLists, previousDetail, id };
    },
    onError: (_err, _vars, context) => {
      context?.previousLists.forEach(([key, data]) => queryClient.setQueryData(key, data));
      if (context) {
        queryClient.setQueryData(taskKey(context.id), context.previousDetail);
      }
    },
    onSettled: (_data, _err, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: taskKey(id) });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

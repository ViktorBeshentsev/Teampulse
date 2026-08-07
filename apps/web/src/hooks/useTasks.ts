import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from "@teampulse/shared";
import { createTask, deleteTask, getTask, getTaskByKey, listTasks, updateTask } from "../api/tasks";

const tasksKey = (boardId?: string, priority?: TaskPriority) =>
  ["tasks", boardId ?? "all", priority ?? "all"] as const;

// Deliberately not nested under "tasks" — useUpdateTask's optimistic patch
// matches every ["tasks", ...] query as a Task[] and .map()s over it; a
// single-task cache entry holding a plain Task would break that.
const taskKey = (id: string) => ["task", id] as const;

// input.storyPoints/assigneeId: undefined means "not part of this patch"
// (keep t's value via spread); explicit null means "clear it" — normalize
// to undefined so the optimistic Task stays type-correct.
function applyPatch(t: Task, input: UpdateTaskInput): Task {
  return {
    ...t,
    ...input,
    storyPoints: input.storyPoints === null ? undefined : (input.storyPoints ?? t.storyPoints),
    assigneeId: input.assigneeId === null ? undefined : (input.assigneeId ?? t.assigneeId),
  };
}

export function useTasks(boardId?: string, priority?: TaskPriority) {
  return useQuery({
    queryKey: tasksKey(boardId, priority),
    queryFn: () => listTasks(boardId, priority),
  });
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

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => createTask(input),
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

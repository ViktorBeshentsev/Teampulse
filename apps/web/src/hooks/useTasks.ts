import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from "@teampulse/shared";
import { createTask, deleteTask, listTasks, updateTask } from "../api/tasks";

const tasksKey = (boardId?: string, priority?: TaskPriority) =>
  ["tasks", boardId ?? "all", priority ?? "all"] as const;

export function useTasks(boardId?: string, priority?: TaskPriority) {
  return useQuery({
    queryKey: tasksKey(boardId, priority),
    queryFn: () => listTasks(boardId, priority),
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
      const previous = queryClient.getQueriesData<Task[]>({ queryKey: ["tasks"] });
      queryClient.setQueriesData<Task[]>({ queryKey: ["tasks"] }, (old) =>
        old?.map((t) => {
          if (t.id !== id) return t;
          // input.storyPoints/assigneeId: undefined means "not part of this
          // patch" (keep t's value via spread); explicit null means "clear
          // it" — normalize to undefined so the optimistic Task stays
          // type-correct.
          return {
            ...t,
            ...input,
            storyPoints: input.storyPoints === null ? undefined : (input.storyPoints ?? t.storyPoints),
            assigneeId: input.assigneeId === null ? undefined : (input.assigneeId ?? t.assigneeId),
          };
        }),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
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

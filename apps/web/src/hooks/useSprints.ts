import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GenerateSprintPeriodInput, UpdateSprintStatusInput } from "@teampulse/shared";
import { generateNextSprintPeriod, getSprintByBoard, listSprints, updateSprintStatus } from "../api/sprints";

export function useSprints(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["sprints", workspaceId ?? "none"],
    queryFn: () => listSprints(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
}

export function useSprintByBoard(boardId: string | undefined) {
  return useQuery({
    queryKey: ["sprints", "board", boardId ?? "none"],
    queryFn: () => getSprintByBoard(boardId as string),
    enabled: Boolean(boardId),
  });
}

export function useUpdateSprintStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSprintStatusInput }) => updateSprintStatus(id, input),
    onSuccess: () => {
      // Broad invalidation — a status change affects this sprint's own
      // ["sprints", "board", boardId] entry, the workspace's ["sprints", wsId]
      // list (SprintTree's dimmed/active styling), and potentially another
      // sprint in the same workspace (starting one 409s a second, but
      // finishing one frees the workspace up to start the next).
      queryClient.invalidateQueries({ queryKey: ["sprints"] });
    },
  });
}

// The "+ Add quarter"/"+ Add year" actions on the workspace overview page —
// extends generation beyond the current+next-quarter default the server
// otherwise maintains on its own ("quarter": one more quarter; "year":
// jumps straight to next year's Q1, skipping any remaining quarters).
export function useGenerateNextSprintPeriod(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: GenerateSprintPeriodInput) => generateNextSprintPeriod(workspaceId as string, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sprints", workspaceId ?? "none"] });
    },
  });
}

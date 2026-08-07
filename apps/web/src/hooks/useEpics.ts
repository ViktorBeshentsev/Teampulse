import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateEpicInput } from "@teampulse/shared";
import { createEpic, listEpics } from "../api/epics";

export function useEpics(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["epics", workspaceId ?? "none"],
    queryFn: () => listEpics(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
}

export function useCreateEpic(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEpicInput) => createEpic(workspaceId as string, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["epics", workspaceId ?? "none"] });
    },
  });
}

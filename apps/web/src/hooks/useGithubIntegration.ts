import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createGithubIssue, getGithubPrStatus } from "../api/github";

export function useCreateGithubIssue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => createGithubIssue(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function usePrStatus(taskId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["github-pr", taskId],
    queryFn: () => getGithubPrStatus(taskId),
    enabled,
  });
}

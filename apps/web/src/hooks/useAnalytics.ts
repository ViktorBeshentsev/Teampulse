import { useQuery } from "@tanstack/react-query";
import { getAnalytics } from "../api/analytics";

export function useAnalytics(workspaceId?: string) {
  return useQuery({
    queryKey: ["analytics", workspaceId ?? ""],
    queryFn: () => getAnalytics(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

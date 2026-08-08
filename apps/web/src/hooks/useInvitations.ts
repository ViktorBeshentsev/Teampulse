import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InviteToWorkspaceInput } from "@teampulse/shared";
import {
  acceptInvitation,
  deferInvitation,
  getUserWorkspaces,
  inviteToWorkspace,
  revokeWorkspaceAccess,
} from "../api/invitations";

export function useInviteToWorkspace() {
  return useMutation({
    mutationFn: ({ workspaceId, input }: { workspaceId: string; input: InviteToWorkspaceInput }) =>
      inviteToWorkspace(workspaceId, input),
  });
}

// Accepting grants the caller membership in the invited workspace, so it now
// shows up wherever ["workspaces"] is read (sidebar, home page) — not just
// ["notifications"].
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => acceptInvitation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });
}

export function useDeferInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deferInvitation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

// Powers ManageWorkspaceAccessModal — which of the caller-visible workspaces
// is this user already a member of.
export function useUserWorkspaces(userId: string) {
  return useQuery({
    queryKey: ["users", userId, "workspaces"],
    queryFn: () => getUserWorkspaces(userId),
  });
}

export function useRevokeWorkspaceAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workspaceId, userId }: { workspaceId: string; userId: string }) =>
      revokeWorkspaceAccess(workspaceId, userId),
    onSuccess: (_data, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ["users", userId, "workspaces"] });
    },
  });
}

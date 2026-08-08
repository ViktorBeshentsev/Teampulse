import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateUserRoleInput } from "@teampulse/shared";
import { listUsers, updateUserRole } from "../api/users";

export function useUsers() {
  return useQuery({
    queryKey: ["users"],
    queryFn: listUsers,
  });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserRoleInput }) => updateUserRole(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

// Resolves a profile page's human-readable URL segment (the user's own
// `name` with whitespace stripped, see ProfilePage.tsx) against the
// already-fetched, app-wide user list — same "small full list, resolve by
// human string client-side" pattern useResolvedBoard.ts uses for
// workspace/board, rather than a dedicated lookup route (there's no
// per-user uniqueness guarantee here, same accepted limitation the rest of
// this app's human-readable-URL convention already has).
export function useResolvedUser(name?: string) {
  const usersQuery = useUsers();
  const user = usersQuery.data?.find((u) => u.name.replace(/\s+/g, "") === name);
  const notFound = usersQuery.data !== undefined && !user;
  return { user, isLoading: usersQuery.isLoading, isError: usersQuery.isError || notFound };
}

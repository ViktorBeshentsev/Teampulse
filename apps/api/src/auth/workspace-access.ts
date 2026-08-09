import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";

// Only admin bypasses membership entirely (full rights over literally
// everything — see require-role.ts). A moderator's elevated permissions
// (board/column/epic/sprint management, inviting others, etc.) only apply
// inside workspaces they've themselves been invited into — same membership
// gate a regular user is under, just with more rights once inside. A regular
// user needs an explicit membership row, granted by accepting an invitation
// (task assignment requires pre-existing membership rather than granting it
// — see isAssignableMember in routes/tasks.ts).
export async function canAccessWorkspace(
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
  userId: string,
  workspaceId: string,
): Promise<boolean> {
  const user = await userRepository.get(userId);
  if (user && user.role === "admin") {
    return true;
  }
  return memberRepository.isMember(workspaceId, userId);
}

// The set of workspace ids a caller may see — `undefined` means "no
// restriction" (admin only), used directly as TaskListFilters.workspaceIds
// and to filter a fetched-in-full workspace list (GET /workspaces).
export async function accessibleWorkspaceIds(
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
  userId: string,
): Promise<string[] | undefined> {
  const user = await userRepository.get(userId);
  if (user && user.role === "admin") {
    return undefined;
  }
  return memberRepository.listWorkspaceIdsForUser(userId);
}

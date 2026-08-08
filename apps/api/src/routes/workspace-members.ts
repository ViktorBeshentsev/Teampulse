import type { FastifyInstance } from "fastify";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { accessibleWorkspaceIds, canAccessWorkspace } from "../auth/workspace-access.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export async function workspaceMemberRoutes(
  app: FastifyInstance,
  workspaceRepository: WorkspaceRepository,
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
) {
  // Revoking access — admin/moderator only, and a moderator may only revoke
  // within a workspace they're themselves a member of (same gate as
  // inviting, see routes/invitations.ts). Idempotent — revoking a
  // non-member 204s the same as revoking an actual member. Deliberately
  // leaves the underlying workspace_invitations row untouched: it's already
  // not "live" (accepted_at is set), so the same pair can be invited again
  // later with no extra cleanup needed here.
  app.delete(
    "/workspaces/:workspaceId/members/:userId",
    { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] },
    async (request, reply) => {
      const { workspaceId, userId } = request.params as { workspaceId: string; userId: string };
      if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
        return reply.status(403).send({ error: "Forbidden" });
      }
      await memberRepository.removeMember(workspaceId, userId);
      return reply.status(204).send();
    },
  );

  // Powers the admin panel's "manage access" modal: of the workspaces the
  // *caller* can themselves reach, which is this other user already a
  // member of? Intersecting with the caller's own accessibleWorkspaceIds
  // means a moderator never learns whether a target belongs to a workspace
  // the moderator themselves can't reach.
  app.get(
    "/users/:id/workspaces",
    { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] },
    async (request) => {
      const { id } = request.params as { id: string };
      const [targetWorkspaceIds, callerWorkspaceIds, allWorkspaces] = await Promise.all([
        memberRepository.listWorkspaceIdsForUser(id),
        accessibleWorkspaceIds(userRepository, memberRepository, request.user.id),
        workspaceRepository.list(),
      ]);
      const targetSet = new Set(targetWorkspaceIds);
      const callerSet = callerWorkspaceIds === undefined ? undefined : new Set(callerWorkspaceIds);
      return allWorkspaces.filter(
        (workspace) => targetSet.has(workspace.id) && (callerSet === undefined || callerSet.has(workspace.id)),
      );
    },
  );
}

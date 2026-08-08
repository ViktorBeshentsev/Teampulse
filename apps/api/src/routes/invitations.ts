import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { inviteToWorkspaceSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import type { NotificationRepository } from "../repositories/notification-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import { DuplicateLiveInvitationError } from "../repositories/workspace-invitation-repository.js";
import type { WorkspaceInvitationRepository } from "../repositories/workspace-invitation-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export async function invitationRoutes(
  app: FastifyInstance,
  invitationRepository: WorkspaceInvitationRepository,
  workspaceRepository: WorkspaceRepository,
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
  notificationRepository: NotificationRepository,
) {
  // Admin/moderator only — inviting someone to a workspace grants them a
  // way in, the same authority level as creating/editing the workspace
  // content itself. See .claude/docs/api.md's Authorization section. An
  // admin can invite into any workspace (full bypass); a moderator must
  // already be a member of the target workspace themselves — a moderator's
  // elevated rights only apply inside workspaces they've been invited into,
  // so they can't invite someone into a workspace they can't reach either.
  app.post(
    "/workspaces/:workspaceId/invitations",
    { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
        return reply.status(403).send({ error: "Forbidden" });
      }
      try {
        const input = inviteToWorkspaceSchema.parse(request.body);
        const workspace = await workspaceRepository.get(workspaceId);
        if (!workspace) {
          return reply.status(404).send({ error: "Workspace not found" });
        }
        const invitedUser = await userRepository.get(input.userId);
        if (!invitedUser) {
          return reply.status(404).send({ error: "User not found" });
        }
        if (await memberRepository.isMember(workspaceId, input.userId)) {
          return reply.status(409).send({ error: "User is already a member of this workspace" });
        }
        const invitation = await invitationRepository.create({
          workspaceId,
          invitedUserId: input.userId,
          invitedByUserId: request.user.id,
        });
        await notificationRepository.create({
          userId: input.userId,
          type: "workspace_invitation",
          invitationId: invitation.id,
        });
        return reply.status(201).send(invitation);
      } catch (error) {
        if (error instanceof DuplicateLiveInvitationError) {
          return reply.status(409).send({ error: error.message });
        }
        return handleZodError(error, reply);
      }
    },
  );

  // Idempotent — re-accepting an already-accepted invitation is a 200 no-op
  // (see WorkspaceInvitationRepository.accept).
  app.post("/invitations/:id/accept", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const invitation = await invitationRepository.get(id);
    if (!invitation) {
      return reply.status(404).send({ error: "Invitation not found" });
    }
    if (invitation.invitedUserId !== request.user.id) {
      return reply.status(403).send({ error: "Forbidden" });
    }
    const accepted = await invitationRepository.accept(id);
    if (!accepted) {
      return reply.status(404).send({ error: "Invitation not found" });
    }
    await memberRepository.addMember(accepted.workspaceId, accepted.invitedUserId);
    await notificationRepository.markReadByInvitationId(accepted.id);
    return accepted;
  });

  // The "Not now" response to the first-visit prompt — only records that the
  // prompt was shown (promptedAt), so it doesn't fire again on the next
  // login. Does NOT decline the invitation — it stays live, surfaced via the
  // bell/notifications page (PATCH /notifications/:id/read is the real
  // decline, see routes/notifications.ts).
  app.post("/invitations/:id/defer", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const invitation = await invitationRepository.get(id);
    if (!invitation) {
      return reply.status(404).send({ error: "Invitation not found" });
    }
    if (invitation.invitedUserId !== request.user.id) {
      return reply.status(403).send({ error: "Forbidden" });
    }
    const deferred = await invitationRepository.defer(id);
    if (!deferred) {
      return reply.status(404).send({ error: "Invitation not found" });
    }
    return deferred;
  });
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}

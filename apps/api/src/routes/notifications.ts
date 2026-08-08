import type { FastifyInstance } from "fastify";
import type { Notification } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { NotificationRepository, StoredNotification } from "../repositories/notification-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceInvitationRepository } from "../repositories/workspace-invitation-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export async function notificationRoutes(
  app: FastifyInstance,
  notificationRepository: NotificationRepository,
  invitationRepository: WorkspaceInvitationRepository,
  workspaceRepository: WorkspaceRepository,
  userRepository: UserRepository,
  taskRepository: TaskRepository,
) {
  // Resolves live display data (workspace/inviter name, task key/title)
  // rather than a stored snapshot, so a rename is always reflected — same
  // "batch-resolve related entities at the route layer" reasoning GET
  // /tasks/mine already uses. Returns undefined for a dangling reference
  // (should be rare/impossible in Postgres, where the linked row's own
  // ON DELETE CASCADE removes the notification too — see db/schema.ts).
  async function enrich(notification: StoredNotification): Promise<Notification | undefined> {
    if (notification.type === "workspace_invitation") {
      if (!notification.invitationId) {
        return undefined;
      }
      const invitation = await invitationRepository.get(notification.invitationId);
      if (!invitation) {
        return undefined;
      }
      const workspace = await workspaceRepository.get(invitation.workspaceId);
      if (!workspace) {
        return undefined;
      }
      const inviter = invitation.invitedByUserId ? await userRepository.get(invitation.invitedByUserId) : undefined;
      return {
        id: notification.id,
        type: "workspace_invitation",
        createdAt: notification.createdAt,
        readAt: notification.readAt,
        invitationId: invitation.id,
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        invitedByName: inviter?.name,
        promptedAt: invitation.promptedAt ?? null,
      };
    }

    if (!notification.taskId) {
      return undefined;
    }
    const task = await taskRepository.get(notification.taskId);
    if (!task) {
      return undefined;
    }
    return {
      id: notification.id,
      type: "task_assigned",
      createdAt: notification.createdAt,
      readAt: notification.readAt,
      taskId: task.id,
      taskKey: task.key,
      taskTitle: task.title,
    };
  }

  // Doubles as the "is there an unprompted invitation" signal for
  // apps/web's InvitationPromptGate — it filters this same list for
  // type === "workspace_invitation" && promptedAt === null rather than a
  // second endpoint (see .claude/docs/web.md).
  app.get("/notifications", { preHandler: requireAuth }, async (request) => {
    const stored = await notificationRepository.listUnreadForUser(request.user.id);
    const enriched = await Promise.all(stored.map((notification) => enrich(notification)));
    return enriched.filter((notification): notification is Notification => notification !== undefined);
  });

  // The real decline for an invitation notification: dismissing it clears
  // the invitation's "live" state (unless already accepted), so the same
  // (workspace, user) pair can be invited again later.
  app.patch("/notifications/:id/read", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const stored = await notificationRepository.get(id);
    if (!stored || stored.userId !== request.user.id) {
      return reply.status(404).send({ error: "Notification not found" });
    }
    if (stored.type === "workspace_invitation" && stored.invitationId) {
      const invitation = await invitationRepository.get(stored.invitationId);
      if (invitation && !invitation.acceptedAt) {
        await invitationRepository.dismiss(invitation.id);
      }
    }
    return await notificationRepository.markRead(id);
  });

  app.post("/notifications/read-all", { preHandler: requireAuth }, async (request) => {
    const stored = await notificationRepository.listUnreadForUser(request.user.id);
    for (const notification of stored) {
      if (notification.type === "workspace_invitation" && notification.invitationId) {
        const invitation = await invitationRepository.get(notification.invitationId);
        if (invitation && !invitation.acceptedAt) {
          await invitationRepository.dismiss(invitation.id);
        }
      }
    }
    await notificationRepository.markAllReadForUser(request.user.id);
    return { success: true };
  });
}

export type NotificationType = "workspace_invitation" | "task_assigned";

// The raw stored row — display data (workspace name, inviter name, task
// key/title) is resolved by the route handler from the other repositories it
// already has access to, the same "batch-resolve related entities at the
// route layer" pattern GET /tasks/mine uses, rather than this repository
// reaching across table boundaries itself.
export interface StoredNotification {
  id: string;
  userId: string;
  type: NotificationType;
  invitationId?: string;
  taskId?: string;
  readAt?: string;
  createdAt: string;
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  invitationId?: string;
  taskId?: string;
}

export interface NotificationRepository {
  create(input: CreateNotificationInput): Promise<StoredNotification>;
  get(id: string): Promise<StoredNotification | undefined>;
  listUnreadForUser(userId: string): Promise<StoredNotification[]>;
  markRead(id: string): Promise<StoredNotification | undefined>;
  markAllReadForUser(userId: string): Promise<void>;
  markReadByInvitationId(invitationId: string): Promise<void>;
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private readonly notifications = new Map<string, StoredNotification>();

  async create(input: CreateNotificationInput): Promise<StoredNotification> {
    const notification: StoredNotification = {
      id: crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      invitationId: input.invitationId,
      taskId: input.taskId,
      createdAt: new Date().toISOString(),
    };
    this.notifications.set(notification.id, notification);
    return notification;
  }

  async get(id: string): Promise<StoredNotification | undefined> {
    return this.notifications.get(id);
  }

  async listUnreadForUser(userId: string): Promise<StoredNotification[]> {
    return [...this.notifications.values()]
      .filter((notification) => notification.userId === userId && notification.readAt === undefined)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  async markRead(id: string): Promise<StoredNotification | undefined> {
    const existing = this.notifications.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: StoredNotification = { ...existing, readAt: new Date().toISOString() };
    this.notifications.set(id, updated);
    return updated;
  }

  async markAllReadForUser(userId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const notification of this.notifications.values()) {
      if (notification.userId === userId && notification.readAt === undefined) {
        this.notifications.set(notification.id, { ...notification, readAt: now });
      }
    }
  }

  async markReadByInvitationId(invitationId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const notification of this.notifications.values()) {
      if (notification.invitationId === invitationId && notification.readAt === undefined) {
        this.notifications.set(notification.id, { ...notification, readAt: now });
      }
    }
  }
}

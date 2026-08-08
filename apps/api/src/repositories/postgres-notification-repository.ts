import type pg from "pg";
import { and, desc, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { notificationsTable } from "../db/drizzle-schema.js";
import type {
  CreateNotificationInput,
  NotificationRepository,
  NotificationType,
  StoredNotification,
} from "./notification-repository.js";

type NotificationRow = typeof notificationsTable.$inferSelect;

function mapRow(row: NotificationRow): StoredNotification {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type as NotificationType,
    invitationId: row.invitationId ?? undefined,
    taskId: row.taskId ?? undefined,
    readAt: row.readAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export class PostgresNotificationRepository implements NotificationRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async create(input: CreateNotificationInput): Promise<StoredNotification> {
    const [row] = await this.db
      .insert(notificationsTable)
      .values({
        id: crypto.randomUUID(),
        userId: input.userId,
        type: input.type,
        invitationId: input.invitationId,
        taskId: input.taskId,
        createdAt: new Date(),
      })
      .returning();
    return mapRow(row);
  }

  async get(id: string): Promise<StoredNotification | undefined> {
    const [row] = await this.db.select().from(notificationsTable).where(eq(notificationsTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async listUnreadForUser(userId: string): Promise<StoredNotification[]> {
    const rows = await this.db
      .select()
      .from(notificationsTable)
      .where(and(eq(notificationsTable.userId, userId), isNull(notificationsTable.readAt)))
      .orderBy(desc(notificationsTable.createdAt));
    return rows.map(mapRow);
  }

  async markRead(id: string): Promise<StoredNotification | undefined> {
    const [row] = await this.db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(eq(notificationsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async markAllReadForUser(userId: string): Promise<void> {
    await this.db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(eq(notificationsTable.userId, userId), isNull(notificationsTable.readAt)));
  }

  async markReadByInvitationId(invitationId: string): Promise<void> {
    await this.db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(eq(notificationsTable.invitationId, invitationId), isNull(notificationsTable.readAt)));
  }
}

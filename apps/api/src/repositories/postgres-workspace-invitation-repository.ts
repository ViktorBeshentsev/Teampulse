import type pg from "pg";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { workspaceInvitationsTable } from "../db/drizzle-schema.js";
import type {
  CreateWorkspaceInvitationInput,
  WorkspaceInvitation,
  WorkspaceInvitationRepository,
} from "./workspace-invitation-repository.js";
import { DuplicateLiveInvitationError } from "./workspace-invitation-repository.js";

type WorkspaceInvitationRow = typeof workspaceInvitationsTable.$inferSelect;

function mapRow(row: WorkspaceInvitationRow): WorkspaceInvitation {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    invitedUserId: row.invitedUserId,
    invitedByUserId: row.invitedByUserId ?? undefined,
    acceptedAt: row.acceptedAt?.toISOString(),
    dismissedAt: row.dismissedAt?.toISOString(),
    promptedAt: row.promptedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

// Postgres unique-violation error code, raised on the
// workspace_invitations_live_idx partial unique index when a live invitation
// already exists for the (workspace, user) pair.
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && error.code === UNIQUE_VIOLATION) {
    return true;
  }
  return "cause" in error && isUniqueViolation(error.cause);
}

export class PostgresWorkspaceInvitationRepository implements WorkspaceInvitationRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async create(input: CreateWorkspaceInvitationInput): Promise<WorkspaceInvitation> {
    try {
      const [row] = await this.db
        .insert(workspaceInvitationsTable)
        .values({
          id: crypto.randomUUID(),
          workspaceId: input.workspaceId,
          invitedUserId: input.invitedUserId,
          invitedByUserId: input.invitedByUserId,
          createdAt: new Date(),
        })
        .returning();
      return mapRow(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateLiveInvitationError(input.workspaceId, input.invitedUserId);
      }
      throw error;
    }
  }

  async get(id: string): Promise<WorkspaceInvitation | undefined> {
    const [row] = await this.db.select().from(workspaceInvitationsTable).where(eq(workspaceInvitationsTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async accept(id: string): Promise<WorkspaceInvitation | undefined> {
    const existing = await this.get(id);
    if (!existing) {
      return undefined;
    }
    if (existing.acceptedAt !== undefined) {
      return existing;
    }
    const [row] = await this.db
      .update(workspaceInvitationsTable)
      .set({ acceptedAt: new Date() })
      .where(eq(workspaceInvitationsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async defer(id: string): Promise<WorkspaceInvitation | undefined> {
    const [row] = await this.db
      .update(workspaceInvitationsTable)
      .set({ promptedAt: new Date() })
      .where(eq(workspaceInvitationsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async dismiss(id: string): Promise<WorkspaceInvitation | undefined> {
    const [row] = await this.db
      .update(workspaceInvitationsTable)
      .set({ dismissedAt: new Date() })
      .where(eq(workspaceInvitationsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }
}

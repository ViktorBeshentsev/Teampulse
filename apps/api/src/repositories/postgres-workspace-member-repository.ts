import type pg from "pg";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { workspaceMembersTable } from "../db/drizzle-schema.js";
import type { WorkspaceMemberRepository } from "./workspace-member-repository.js";

export class PostgresWorkspaceMemberRepository implements WorkspaceMemberRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async isMember(workspaceId: string, userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ workspaceId: workspaceMembersTable.workspaceId })
      .from(workspaceMembersTable)
      .where(and(eq(workspaceMembersTable.workspaceId, workspaceId), eq(workspaceMembersTable.userId, userId)));
    return row !== undefined;
  }

  async addMember(workspaceId: string, userId: string): Promise<void> {
    await this.db
      .insert(workspaceMembersTable)
      .values({ workspaceId, userId, createdAt: new Date() })
      .onConflictDoNothing();
  }

  async removeMember(workspaceId: string, userId: string): Promise<void> {
    await this.db
      .delete(workspaceMembersTable)
      .where(and(eq(workspaceMembersTable.workspaceId, workspaceId), eq(workspaceMembersTable.userId, userId)));
  }

  async listWorkspaceIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ workspaceId: workspaceMembersTable.workspaceId })
      .from(workspaceMembersTable)
      .where(eq(workspaceMembersTable.userId, userId));
    return rows.map((row) => row.workspaceId);
  }

  async listUserIdsForWorkspace(workspaceId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: workspaceMembersTable.userId })
      .from(workspaceMembersTable)
      .where(eq(workspaceMembersTable.workspaceId, workspaceId));
    return rows.map((row) => row.userId);
  }
}

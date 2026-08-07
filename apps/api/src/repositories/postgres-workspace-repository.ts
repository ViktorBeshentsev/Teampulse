import type pg from "pg";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { CreateWorkspaceInput, UpdateWorkspaceInput, Workspace } from "@teampulse/shared";
import { workspacesTable } from "../db/drizzle-schema.js";
import type { WorkspaceRepository } from "./workspace-repository.js";
import { DuplicateWorkspaceKeyError } from "./workspace-repository.js";

type WorkspaceRow = typeof workspacesTable.$inferSelect;

function mapRow(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    name: row.name,
    key: row.key,
    description: row.description ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Postgres unique-violation error code, raised on the `workspaces.key` UNIQUE
// constraint when two creates/renames race for the same key.
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && error.code === UNIQUE_VIOLATION) {
    return true;
  }
  // drizzle-orm wraps the underlying pg error in a DrizzleQueryError,
  // exposing the original as `.cause` rather than re-throwing it directly.
  return "cause" in error && isUniqueViolation(error.cause);
}

export class PostgresWorkspaceRepository implements WorkspaceRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(): Promise<Workspace[]> {
    const rows = await this.db.select().from(workspacesTable).orderBy(workspacesTable.name);
    return rows.map(mapRow);
  }

  async get(id: string): Promise<Workspace | undefined> {
    const [row] = await this.db.select().from(workspacesTable).where(eq(workspacesTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async create(input: CreateWorkspaceInput): Promise<Workspace> {
    try {
      const now = new Date();
      const [row] = await this.db
        .insert(workspacesTable)
        .values({
          id: crypto.randomUUID(),
          name: input.name,
          key: input.key,
          nextTicketNumber: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapRow(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateWorkspaceKeyError(input.key);
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateWorkspaceInput): Promise<Workspace | undefined> {
    try {
      const [row] = await this.db
        .update(workspacesTable)
        .set({
          ...(input.name !== undefined && { name: input.name }),
          ...(input.key !== undefined && { key: input.key }),
          ...(input.description !== undefined && { description: input.description }),
          updatedAt: new Date(),
        })
        .where(eq(workspacesTable.id, id))
        .returning();
      return row ? mapRow(row) : undefined;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateWorkspaceKeyError(input.key ?? "");
      }
      throw error;
    }
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db.delete(workspacesTable).where(eq(workspacesTable.id, id)).returning();
    return rows.length > 0;
  }

  async reserveNextTicketNumber(id: string): Promise<{ workspaceKey: string; number: number } | undefined> {
    // A single atomic UPDATE ... RETURNING — Postgres's row-level locking
    // serializes concurrent calls, so each gets a distinct ticket number with
    // no separate SELECT-then-UPDATE race window.
    const [row] = await this.db
      .update(workspacesTable)
      .set({ nextTicketNumber: sql`${workspacesTable.nextTicketNumber} + 1` })
      .where(eq(workspacesTable.id, id))
      .returning({ key: workspacesTable.key, nextTicketNumber: workspacesTable.nextTicketNumber });
    if (!row) {
      return undefined;
    }
    return { workspaceKey: row.key, number: row.nextTicketNumber - 1 };
  }
}

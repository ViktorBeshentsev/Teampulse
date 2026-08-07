import type pg from "pg";
import { asc, count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Board, BoardType, UpdateBoardInput } from "@teampulse/shared";
import { boardsTable } from "../db/drizzle-schema.js";
import type { BoardRepository, CreateBoardRepositoryInput } from "./board-repository.js";

type BoardRow = typeof boardsTable.$inferSelect;

function mapRow(row: BoardRow): Board {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    type: row.type as BoardType,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PostgresBoardRepository implements BoardRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async listByWorkspace(workspaceId: string): Promise<Board[]> {
    const rows = await this.db
      .select()
      .from(boardsTable)
      .where(eq(boardsTable.workspaceId, workspaceId))
      .orderBy(asc(boardsTable.position));
    return rows.map(mapRow);
  }

  async get(id: string): Promise<Board | undefined> {
    const [row] = await this.db.select().from(boardsTable).where(eq(boardsTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async create(workspaceId: string, input: CreateBoardRepositoryInput): Promise<Board> {
    const [{ value: existingCount }] = await this.db
      .select({ value: count() })
      .from(boardsTable)
      .where(eq(boardsTable.workspaceId, workspaceId));
    const now = new Date();
    const [row] = await this.db
      .insert(boardsTable)
      .values({
        id: crypto.randomUUID(),
        workspaceId,
        name: input.name,
        type: input.type ?? "kanban",
        position: existingCount,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapRow(row);
  }

  async update(id: string, input: UpdateBoardInput): Promise<Board | undefined> {
    const [row] = await this.db
      .update(boardsTable)
      .set({
        ...(input.name !== undefined && { name: input.name }),
        ...(input.position !== undefined && { position: input.position }),
        updatedAt: new Date(),
      })
      .where(eq(boardsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db.delete(boardsTable).where(eq(boardsTable.id, id)).returning();
    return rows.length > 0;
  }
}

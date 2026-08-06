import type pg from "pg";
import { asc, count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { BoardColumn, CreateBoardColumnInput, UpdateBoardColumnInput } from "@teampulse/shared";
import { boardColumnsTable } from "../db/drizzle-schema.js";
import type { BoardColumnRepository } from "./board-column-repository.js";

type BoardColumnRow = typeof boardColumnsTable.$inferSelect;

function mapRow(row: BoardColumnRow): BoardColumn {
  return {
    id: row.id,
    boardId: row.boardId,
    label: row.label,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PostgresBoardColumnRepository implements BoardColumnRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async listByBoard(boardId: string): Promise<BoardColumn[]> {
    const rows = await this.db
      .select()
      .from(boardColumnsTable)
      .where(eq(boardColumnsTable.boardId, boardId))
      .orderBy(asc(boardColumnsTable.position));
    return rows.map(mapRow);
  }

  async get(id: string): Promise<BoardColumn | undefined> {
    const [row] = await this.db.select().from(boardColumnsTable).where(eq(boardColumnsTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async create(boardId: string, input: CreateBoardColumnInput): Promise<BoardColumn> {
    const [{ value: existingCount }] = await this.db
      .select({ value: count() })
      .from(boardColumnsTable)
      .where(eq(boardColumnsTable.boardId, boardId));
    const [row] = await this.db
      .insert(boardColumnsTable)
      .values({
        id: crypto.randomUUID(),
        boardId,
        label: input.label,
        position: existingCount,
        createdAt: new Date(),
      })
      .returning();
    return mapRow(row);
  }

  async update(id: string, input: UpdateBoardColumnInput): Promise<BoardColumn | undefined> {
    const [row] = await this.db
      .update(boardColumnsTable)
      .set({
        ...(input.label !== undefined && { label: input.label }),
        ...(input.position !== undefined && { position: input.position }),
      })
      .where(eq(boardColumnsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db.delete(boardColumnsTable).where(eq(boardColumnsTable.id, id)).returning();
    return rows.length > 0;
  }
}

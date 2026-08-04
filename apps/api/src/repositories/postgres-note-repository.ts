import type pg from "pg";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { CreateNoteInput, Note, UpdateNoteInput } from "@teampulse/shared";
import { notesTable } from "../db/drizzle-schema.js";
import type { NoteRepository } from "./note-repository.js";

type NoteRow = typeof notesTable.$inferSelect;

function mapRow(row: NoteRow): Note {
  return {
    id: row.id,
    taskId: row.taskId ?? undefined,
    authorId: row.authorId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PostgresNoteRepository implements NoteRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(taskId?: string): Promise<Note[]> {
    const rows = await this.db
      .select()
      .from(notesTable)
      .where(taskId ? eq(notesTable.taskId, taskId) : undefined)
      .orderBy(notesTable.createdAt);
    return rows.map(mapRow);
  }

  async get(id: string): Promise<Note | undefined> {
    const [row] = await this.db.select().from(notesTable).where(eq(notesTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async create(input: CreateNoteInput): Promise<Note> {
    const now = new Date();
    const [row] = await this.db
      .insert(notesTable)
      .values({
        id: crypto.randomUUID(),
        taskId: input.taskId ?? null,
        authorId: input.authorId,
        body: input.body,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapRow(row);
  }

  async update(id: string, input: UpdateNoteInput): Promise<Note | undefined> {
    const [row] = await this.db
      .update(notesTable)
      .set({ body: input.body, updatedAt: new Date() })
      .where(eq(notesTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async remove(id: string): Promise<boolean> {
    const [row] = await this.db.delete(notesTable).where(eq(notesTable.id, id)).returning();
    return Boolean(row);
  }
}

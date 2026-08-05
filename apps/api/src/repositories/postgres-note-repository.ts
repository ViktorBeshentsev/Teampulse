import type pg from "pg";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Note, UpdateNoteInput } from "@teampulse/shared";
import { noteEventsTable, notesTable } from "../db/drizzle-schema.js";
import type { CreateNoteRepositoryInput, NoteRepository } from "./note-repository.js";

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

  async create(input: CreateNoteRepositoryInput): Promise<Note> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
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
      const note = mapRow(row);
      await tx.insert(noteEventsTable).values({
        noteId: note.id,
        eventType: "created",
        payload: note,
        createdAt: new Date(),
      });
      return note;
    });
  }

  async update(id: string, input: UpdateNoteInput): Promise<Note | undefined> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(notesTable)
        .set({ body: input.body, updatedAt: new Date() })
        .where(eq(notesTable.id, id))
        .returning();
      if (!row) {
        return undefined;
      }
      const note = mapRow(row);
      await tx.insert(noteEventsTable).values({
        noteId: note.id,
        eventType: "updated",
        payload: note,
        createdAt: new Date(),
      });
      return note;
    });
  }

  async remove(id: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(notesTable).where(eq(notesTable.id, id));
      if (!row) {
        return false;
      }
      // The event must be inserted before the DELETE — the FK requires the
      // parent row to still exist at insert time. ON DELETE SET NULL then
      // detaches it from the row being removed within this same transaction.
      await tx.insert(noteEventsTable).values({
        noteId: row.id,
        eventType: "deleted",
        payload: mapRow(row),
        createdAt: new Date(),
      });
      await tx.delete(notesTable).where(eq(notesTable.id, id));
      return true;
    });
  }
}

import type { CreateNoteInput, Note, UpdateNoteInput } from "@teampulse/shared";

export interface NoteRepository {
  list(taskId?: string): Promise<Note[]>;
  get(id: string): Promise<Note | undefined>;
  create(input: CreateNoteInput): Promise<Note>;
  update(id: string, input: UpdateNoteInput): Promise<Note | undefined>;
  remove(id: string): Promise<boolean>;
}

export class InMemoryNoteRepository implements NoteRepository {
  private readonly notes = new Map<string, Note>();

  async list(taskId?: string): Promise<Note[]> {
    const all = [...this.notes.values()];
    return all.filter((note) => !taskId || note.taskId === taskId);
  }

  async get(id: string): Promise<Note | undefined> {
    return this.notes.get(id);
  }

  async create(input: CreateNoteInput): Promise<Note> {
    const now = new Date().toISOString();
    const note: Note = {
      id: crypto.randomUUID(),
      taskId: input.taskId,
      authorId: input.authorId,
      body: input.body,
      createdAt: now,
      updatedAt: now,
    };
    this.notes.set(note.id, note);
    return note;
  }

  async update(id: string, input: UpdateNoteInput): Promise<Note | undefined> {
    const existing = this.notes.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Note = {
      ...existing,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    this.notes.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.notes.delete(id);
  }
}

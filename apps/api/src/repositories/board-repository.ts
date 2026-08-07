import type { Board, BoardType, UpdateBoardInput } from "@teampulse/shared";

// Repository-level input, distinct from the wire-level CreateBoardInput —
// that one's `type` is narrowed to the user-creatable subset
// (userCreatableBoardTypeSchema, "kanban" | "backlog") so a client can never
// POST a "sprint" board; internal callers (services/sprint-service.ts) need
// the full BoardType to provision sprint boards, which never go through
// that Zod schema at all (they're server code, not parsing untrusted JSON).
export interface CreateBoardRepositoryInput {
  name: string;
  type?: BoardType;
}

export interface BoardRepository {
  listByWorkspace(workspaceId: string): Promise<Board[]>;
  get(id: string): Promise<Board | undefined>;
  create(workspaceId: string, input: CreateBoardRepositoryInput): Promise<Board>;
  update(id: string, input: UpdateBoardInput): Promise<Board | undefined>;
  remove(id: string): Promise<boolean>;
}

export class InMemoryBoardRepository implements BoardRepository {
  private readonly boards = new Map<string, Board>();

  async listByWorkspace(workspaceId: string): Promise<Board[]> {
    return [...this.boards.values()]
      .filter((board) => board.workspaceId === workspaceId)
      .sort((a, b) => a.position - b.position);
  }

  async get(id: string): Promise<Board | undefined> {
    return this.boards.get(id);
  }

  async create(workspaceId: string, input: CreateBoardRepositoryInput): Promise<Board> {
    const position = (await this.listByWorkspace(workspaceId)).length;
    const now = new Date().toISOString();
    const board: Board = {
      id: crypto.randomUUID(),
      workspaceId,
      name: input.name,
      type: input.type ?? "kanban",
      position,
      createdAt: now,
      updatedAt: now,
    };
    this.boards.set(board.id, board);
    return board;
  }

  async update(id: string, input: UpdateBoardInput): Promise<Board | undefined> {
    const existing = this.boards.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Board = { ...existing, ...input, updatedAt: new Date().toISOString() };
    this.boards.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.boards.delete(id);
  }
}

import type { Board, CreateBoardInput, UpdateBoardInput } from "@teampulse/shared";

export interface BoardRepository {
  listByWorkspace(workspaceId: string): Promise<Board[]>;
  get(id: string): Promise<Board | undefined>;
  create(workspaceId: string, input: CreateBoardInput): Promise<Board>;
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

  async create(workspaceId: string, input: CreateBoardInput): Promise<Board> {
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

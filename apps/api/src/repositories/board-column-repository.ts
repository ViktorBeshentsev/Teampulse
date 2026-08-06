import type { BoardColumn, CreateBoardColumnInput, UpdateBoardColumnInput } from "@teampulse/shared";

export interface BoardColumnRepository {
  listByBoard(boardId: string): Promise<BoardColumn[]>;
  get(id: string): Promise<BoardColumn | undefined>;
  create(boardId: string, input: CreateBoardColumnInput): Promise<BoardColumn>;
  update(id: string, input: UpdateBoardColumnInput): Promise<BoardColumn | undefined>;
  remove(id: string): Promise<boolean>;
}

export class InMemoryBoardColumnRepository implements BoardColumnRepository {
  private readonly columns = new Map<string, BoardColumn>();

  async listByBoard(boardId: string): Promise<BoardColumn[]> {
    return [...this.columns.values()]
      .filter((column) => column.boardId === boardId)
      .sort((a, b) => a.position - b.position);
  }

  async get(id: string): Promise<BoardColumn | undefined> {
    return this.columns.get(id);
  }

  async create(boardId: string, input: CreateBoardColumnInput): Promise<BoardColumn> {
    const position = (await this.listByBoard(boardId)).length;
    const column: BoardColumn = {
      id: crypto.randomUUID(),
      boardId,
      label: input.label,
      position,
      createdAt: new Date().toISOString(),
    };
    this.columns.set(column.id, column);
    return column;
  }

  async update(id: string, input: UpdateBoardColumnInput): Promise<BoardColumn | undefined> {
    const existing = this.columns.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: BoardColumn = { ...existing, ...input };
    this.columns.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.columns.delete(id);
  }
}

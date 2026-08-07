import type pg from "pg";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Sprint, SprintStatus } from "@teampulse/shared";
import { sprintsTable } from "../db/drizzle-schema.js";
import type { CreateSprintRepositoryInput, SprintRepository } from "./sprint-repository.js";

type SprintRow = typeof sprintsTable.$inferSelect;

function mapRow(row: SprintRow): Sprint {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    boardId: row.boardId,
    sprintIndex: row.sprintIndex,
    quarterLabel: row.quarterLabel,
    sprintNumberInQuarter: row.sprintNumberInQuarter,
    code: row.code,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status as SprintStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PostgresSprintRepository implements SprintRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async listByWorkspace(workspaceId: string): Promise<Sprint[]> {
    const rows = await this.db
      .select()
      .from(sprintsTable)
      .where(eq(sprintsTable.workspaceId, workspaceId))
      .orderBy(sprintsTable.sprintIndex);
    return rows.map(mapRow);
  }

  async getLatest(workspaceId: string): Promise<Sprint | undefined> {
    const [row] = await this.db
      .select()
      .from(sprintsTable)
      .where(eq(sprintsTable.workspaceId, workspaceId))
      .orderBy(desc(sprintsTable.sprintIndex))
      .limit(1);
    return row ? mapRow(row) : undefined;
  }

  async get(id: string): Promise<Sprint | undefined> {
    const [row] = await this.db.select().from(sprintsTable).where(eq(sprintsTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async getByBoardId(boardId: string): Promise<Sprint | undefined> {
    const [row] = await this.db.select().from(sprintsTable).where(eq(sprintsTable.boardId, boardId));
    return row ? mapRow(row) : undefined;
  }

  async create(input: CreateSprintRepositoryInput): Promise<Sprint> {
    const now = new Date();
    const [row] = await this.db
      .insert(sprintsTable)
      .values({
        id: crypto.randomUUID(),
        workspaceId: input.workspaceId,
        boardId: input.boardId,
        sprintIndex: input.sprintIndex,
        quarterLabel: input.quarterLabel,
        sprintNumberInQuarter: input.sprintNumberInQuarter,
        code: input.code,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status ?? "planned",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapRow(row);
  }

  async updateStatus(id: string, status: SprintStatus): Promise<Sprint | undefined> {
    const [row] = await this.db
      .update(sprintsTable)
      .set({ status, updatedAt: new Date() })
      .where(eq(sprintsTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }
}

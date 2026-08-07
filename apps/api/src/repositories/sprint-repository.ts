import type { Sprint, SprintStatus } from "@teampulse/shared";

export interface CreateSprintRepositoryInput {
  workspaceId: string;
  boardId: string;
  sprintIndex: number;
  quarterLabel: string;
  sprintNumberInQuarter: number;
  code: string;
  startDate: string;
  endDate: string;
  status?: SprintStatus;
}

export interface SprintRepository {
  listByWorkspace(workspaceId: string): Promise<Sprint[]>;
  // The highest sprint_index generated so far for this workspace, or
  // undefined if none exist yet — the ensure-service's resume point.
  getLatest(workspaceId: string): Promise<Sprint | undefined>;
  get(id: string): Promise<Sprint | undefined>;
  getByBoardId(boardId: string): Promise<Sprint | undefined>;
  create(input: CreateSprintRepositoryInput): Promise<Sprint>;
  updateStatus(id: string, status: SprintStatus): Promise<Sprint | undefined>;
}

export class InMemorySprintRepository implements SprintRepository {
  private readonly sprints = new Map<string, Sprint>();

  async listByWorkspace(workspaceId: string): Promise<Sprint[]> {
    return [...this.sprints.values()]
      .filter((sprint) => sprint.workspaceId === workspaceId)
      .sort((a, b) => a.sprintIndex - b.sprintIndex);
  }

  async getLatest(workspaceId: string): Promise<Sprint | undefined> {
    const all = await this.listByWorkspace(workspaceId);
    return all[all.length - 1];
  }

  async get(id: string): Promise<Sprint | undefined> {
    return this.sprints.get(id);
  }

  async getByBoardId(boardId: string): Promise<Sprint | undefined> {
    return [...this.sprints.values()].find((sprint) => sprint.boardId === boardId);
  }

  async create(input: CreateSprintRepositoryInput): Promise<Sprint> {
    if ([...this.sprints.values()].some((s) => s.workspaceId === input.workspaceId && s.sprintIndex === input.sprintIndex)) {
      throw new DuplicateSprintIndexError(input.workspaceId, input.sprintIndex);
    }
    const now = new Date().toISOString();
    const sprint: Sprint = {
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
    };
    this.sprints.set(sprint.id, sprint);
    return sprint;
  }

  async updateStatus(id: string, status: SprintStatus): Promise<Sprint | undefined> {
    const existing = this.sprints.get(id);
    if (!existing) {
      return undefined;
    }
    if (status === "active" && existing.status !== "active") {
      const alreadyActive = [...this.sprints.values()].some(
        (s) => s.workspaceId === existing.workspaceId && s.id !== id && s.status === "active",
      );
      if (alreadyActive) {
        throw new DuplicateActiveSprintError(existing.workspaceId);
      }
    }
    const updated: Sprint = { ...existing, status, updatedAt: new Date().toISOString() };
    this.sprints.set(id, updated);
    return updated;
  }
}

// Mirrors the real (workspace_id, sprint_index) unique constraint so the
// in-memory double behaves the same way the Postgres one does when the
// ensure-service's per-index unique-violation-catch logic runs against it
// (e.g. in route tests that don't spin up a real Postgres).
export class DuplicateSprintIndexError extends Error {
  constructor(workspaceId: string, sprintIndex: number) {
    super(`Sprint index ${sprintIndex} already exists for workspace ${workspaceId}`);
  }
}

// Mirrors the real partial unique index on (workspace_id) WHERE status =
// 'active' — the race-condition backstop behind PATCH /sprints/:id's own
// check-then-act pre-check (routes/sprints.ts).
export class DuplicateActiveSprintError extends Error {
  constructor(workspaceId: string) {
    super(`Workspace ${workspaceId} already has an active sprint`);
  }
}

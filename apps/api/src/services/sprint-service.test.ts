import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { ensureSprintsUpToDate } from "./sprint-service.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const TODAY = new Date(Date.UTC(2026, 7, 7)); // 2026-08-07, this environment's "today"

function buildDeps() {
  return {
    boardRepository: new InMemoryBoardRepository(),
    boardColumnRepository: new InMemoryBoardColumnRepository(),
    sprintRepository: new InMemorySprintRepository(),
  };
}

describe("ensureSprintsUpToDate", () => {
  let deps: ReturnType<typeof buildDeps>;

  beforeEach(() => {
    deps = buildDeps();
  });

  it("generates every sprint through the end of next quarter, with correctly quarter-scoped codes", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(sprints).toHaveLength(26);
    expect(sprints[0]).toMatchObject({ sprintIndex: 0, code: "2026Q1S1", quarterLabel: "2026Q1" });
    // Sprint 6 straddles the Q1/Q2 boundary (starts 2026-03-30) but is still
    // the 7th and last sprint counted in Q1.
    expect(sprints[6]).toMatchObject({ sprintIndex: 6, code: "2026Q1S7", quarterLabel: "2026Q1" });
    // The in-quarter counter resets to 1 for the first Q2 sprint.
    expect(sprints[7]).toMatchObject({ sprintIndex: 7, code: "2026Q2S1", quarterLabel: "2026Q2" });
    expect(sprints[25].sprintIndex).toBe(25);
  });

  it("each generated sprint gets a real, distinct board with the 4 default kanban columns", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const boardIds = new Set(sprints.map((s) => s.boardId));
    expect(boardIds.size).toBe(sprints.length);

    const board = await deps.boardRepository.get(sprints[0].boardId);
    expect(board).toMatchObject({ name: "2026Q1S1", type: "sprint" });
    const columns = await deps.boardColumnRepository.listByBoard(sprints[0].boardId);
    expect(columns.map((c) => c.label)).toEqual(["Todo", "In Progress", "Review", "Done"]);
  });

  it("marks every sprint whose window has fully elapsed as completed, and the current/future ones as planned", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    // Sprint 15 spans 2026-08-03..2026-08-16, containing "today" (Aug 7).
    expect(sprints[14].status).toBe("completed");
    expect(sprints[15].status).toBe("planned");
    expect(sprints[25].status).toBe("planned");
  });

  it("is idempotent — a second call with the same referenceDate creates nothing new", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const first = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const second = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(second).toEqual(first);
  });

  it("tops up the buffer as time advances, continuing the quarter/number sequence correctly", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const before = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(before).toHaveLength(26);

    // Three months later — now in Q4, so the buffer should extend into Q1 2027.
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, new Date(Date.UTC(2026, 10, 7)));
    const after = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(after.length).toBeGreaterThan(before.length);
    // The originally-generated sprints keep their identity/code — only their
    // `status` may have legitimately advanced (more of them are now elapsed
    // relative to the later referenceDate) and `updatedAt` along with it.
    expect(after.slice(0, before.length).map((s) => ({ id: s.id, code: s.code, boardId: s.boardId }))).toEqual(
      before.map((s) => ({ id: s.id, code: s.code, boardId: s.boardId })),
    );
    expect(after[after.length - 1].quarterLabel).toBe("2027Q1");
  });

  it("keeps independent sprint sequences per workspace", async () => {
    const otherWorkspaceId = "22222222-2222-2222-2222-222222222222";

    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    await ensureSprintsUpToDate(deps, otherWorkspaceId, TODAY);

    const a = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const b = await deps.sprintRepository.listByWorkspace(otherWorkspaceId);
    expect(a).toHaveLength(b.length);
    expect(a[0].code).toBe(b[0].code);
    expect(a[0].id).not.toBe(b[0].id);
    expect(a[0].boardId).not.toBe(b[0].boardId);
  });
});

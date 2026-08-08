import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import {
  ensureSprintsUpToDate,
  generateNextQuarter,
  generateNextYear,
  PreviousYearIncompleteError,
  seedCurrentQuarterSprints,
} from "./sprint-service.js";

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

  it("for a brand-new workspace, generates only from the current sprint through the end of the current quarter — never an already-elapsed sprint from earlier in the same quarter, and never into next quarter", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(sprints).toHaveLength(5);
    // Sprint 15 (2026-08-03..2026-08-16) contains "today" — the 3rd sprint
    // of Q3, not the 1st; sprints 13/14 (already elapsed) are never created.
    expect(sprints[0]).toMatchObject({ sprintIndex: 15, code: "2026Q3S3", quarterLabel: "2026Q3" });
    expect(sprints[4]).toMatchObject({ sprintIndex: 19, code: "2026Q3S7", quarterLabel: "2026Q3" });
  });

  it("each generated sprint gets a real, distinct board with the 4 default kanban columns", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const boardIds = new Set(sprints.map((s) => s.boardId));
    expect(boardIds.size).toBe(sprints.length);

    const board = await deps.boardRepository.get(sprints[0].boardId);
    expect(board).toMatchObject({ name: "2026Q3S3", type: "sprint" });
    const columns = await deps.boardColumnRepository.listByBoard(sprints[0].boardId);
    expect(columns.map((c) => c.label)).toEqual(["Todo", "In Progress", "Review", "Done"]);
  });

  it("a brand-new workspace's freshly generated sprints are never already-completed — the current one and every later one stay planned", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(sprints.every((s) => s.status === "planned")).toBe(true);
  });

  it("is idempotent — a second call with the same referenceDate creates nothing new", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const first = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const second = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(second).toEqual(first);
  });

  it("tops up the buffer as time advances, continuing the quarter/number sequence correctly, and completes elapsed sprints along the way", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const before = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(before).toHaveLength(5);

    // Three months later — now in Q4, so the buffer should extend through
    // the end of Q4, but no further (never into Q1 2027 automatically).
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, new Date(Date.UTC(2026, 10, 7)));
    const after = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(after.length).toBeGreaterThan(before.length);
    // The originally-generated sprints keep their identity/code — only their
    // `status` may have legitimately advanced (more of them are now elapsed
    // relative to the later referenceDate) and `updatedAt` along with it.
    expect(after.slice(0, before.length).map((s) => ({ id: s.id, code: s.code, boardId: s.boardId }))).toEqual(
      before.map((s) => ({ id: s.id, code: s.code, boardId: s.boardId })),
    );
    expect(after[after.length - 1].quarterLabel).toBe("2026Q4");
    // Sprint 15 (2026-08-03..2026-08-16) is well elapsed by Nov 7.
    expect(after.find((s) => s.sprintIndex === 15)?.status).toBe("completed");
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

describe("generateNextQuarter", () => {
  let deps: ReturnType<typeof buildDeps>;

  beforeEach(() => {
    deps = buildDeps();
  });

  it("extends exactly one quarter beyond whatever is currently the furthest-generated quarter", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const before = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(before[before.length - 1].quarterLabel).toBe("2026Q3");

    await generateNextQuarter(deps, WORKSPACE_ID, TODAY);
    const after = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(after.length).toBeGreaterThan(before.length);
    expect(after[after.length - 1].quarterLabel).toBe("2026Q4");
    // The new quarter's numbering starts fresh at 1, independent of Q3 2026's.
    const firstNewQuarterSprint = after.find((s) => s.quarterLabel === "2026Q4");
    expect(firstNewQuarterSprint).toMatchObject({ code: "2026Q4S1", sprintNumberInQuarter: 1 });
  });

  it("also works for a brand-new workspace with no sprints yet", async () => {
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY);
    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(sprints[0].quarterLabel).toBe("2026Q3");
    expect(sprints[sprints.length - 1].quarterLabel).toBe("2026Q4");
  });

  it("is cumulative, not idempotent — calling it twice extends two quarters further, matching a user clicking the button twice", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY);
    const afterFirstClick = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(afterFirstClick[afterFirstClick.length - 1].quarterLabel).toBe("2026Q4");

    await generateNextQuarter(deps, WORKSPACE_ID, TODAY);
    const afterSecondClick = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(afterSecondClick.length).toBeGreaterThan(afterFirstClick.length);
    expect(afterSecondClick[afterSecondClick.length - 1].quarterLabel).toBe("2027Q1");
  });
});

describe("generateNextYear", () => {
  let deps: ReturnType<typeof buildDeps>;

  beforeEach(() => {
    deps = buildDeps();
  });

  it("rejects with PreviousYearIncompleteError when the furthest-generated quarter isn't a Q4 yet", async () => {
    // referenceDate in Q1 -> the ensureSprintsUpToDate baseline only ever
    // reaches Q1 2026 itself (current quarter only) -> not a Q4 -> rejected.
    const midYearDate = new Date(Date.UTC(2026, 0, 15));

    await expect(generateNextYear(deps, WORKSPACE_ID, midYearDate)).rejects.toThrow(PreviousYearIncompleteError);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const quarterLabels = [...new Set(sprints.map((s) => s.quarterLabel))];
    expect(quarterLabels).toEqual(["2026Q1"]);
  });

  it("succeeds and is perfectly contiguous (no gap) once the furthest quarter is already a Q4", async () => {
    // TODAY (Q3 2026) baseline only reaches Q3 on its own now — bring it to
    // Q4 explicitly first via "+ Add quarter" before Q4 is actually reached.
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY);
    const before = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    expect(before[before.length - 1].quarterLabel).toBe("2026Q4");

    await generateNextYear(deps, WORKSPACE_ID, TODAY);
    const after = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(after.length).toBeGreaterThan(before.length);
    expect(after[after.length - 1].quarterLabel).toBe("2027Q1");
    const firstNewYearSprint = after.find((s) => s.quarterLabel === "2027Q1");
    expect(firstNewYearSprint).toMatchObject({ code: "2027Q1S1", sprintNumberInQuarter: 1 });
    // Contiguous: every index between the old and new latest exists, no gap.
    const indices = after.map((s) => s.sprintIndex).sort((a, b) => a - b);
    for (let i = 1; i < indices.length; i++) {
      expect(indices[i]).toBe(indices[i - 1] + 1);
    }
  });

  it("also works for a brand-new workspace with no sprints yet, when today's own quarter is already a Q4", async () => {
    const q4Date = new Date(Date.UTC(2026, 10, 7)); // 2026-11-07, Q4 — baseline lands on Q4 directly.
    await generateNextYear(deps, WORKSPACE_ID, q4Date);
    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(sprints[0].quarterLabel).toBe("2026Q4");
    expect(sprints[sprints.length - 1].quarterLabel).toBe("2027Q1");
  });

  it("rejects a second call right after the first, since the new latest quarter (Q1) isn't a Q4", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY); // -> 2026Q3
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY); // -> 2026Q4
    await generateNextYear(deps, WORKSPACE_ID, TODAY); // -> 2027Q1

    await expect(generateNextYear(deps, WORKSPACE_ID, TODAY)).rejects.toThrow(PreviousYearIncompleteError);
  });

  it("becomes usable again once + Add quarter has filled the new year out to its own Q4", async () => {
    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY); // -> 2026Q3
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY); // -> 2026Q4
    await generateNextYear(deps, WORKSPACE_ID, TODAY); // -> 2027Q1
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY); // -> 2027Q2
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY); // -> 2027Q3
    await generateNextQuarter(deps, WORKSPACE_ID, TODAY); // -> 2027Q4

    await generateNextYear(deps, WORKSPACE_ID, TODAY);
    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    expect(sprints[sprints.length - 1].quarterLabel).toBe("2028Q1");
  });
});

describe("seedCurrentQuarterSprints", () => {
  let deps: ReturnType<typeof buildDeps>;

  beforeEach(() => {
    deps = buildDeps();
  });

  it("generates only the current quarter — not next quarter too", async () => {
    await seedCurrentQuarterSprints(deps, WORKSPACE_ID, TODAY);

    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const quarterLabels = [...new Set(sprints.map((s) => s.quarterLabel))];
    expect(quarterLabels).toEqual(["2026Q3"]);
    expect(sprints[0]).toMatchObject({ sprintIndex: 15, code: "2026Q3S3" });
    expect(sprints[sprints.length - 1]).toMatchObject({ sprintIndex: 19, code: "2026Q3S7" });
  });

  it("a subsequent ensureSprintsUpToDate call is a no-op, now that both target the same current-quarter-only baseline", async () => {
    await seedCurrentQuarterSprints(deps, WORKSPACE_ID, TODAY);

    await ensureSprintsUpToDate(deps, WORKSPACE_ID, TODAY);
    const sprints = await deps.sprintRepository.listByWorkspace(WORKSPACE_ID);

    const quarterLabels = [...new Set(sprints.map((s) => s.quarterLabel))];
    expect(quarterLabels).toEqual(["2026Q3"]);
  });
});

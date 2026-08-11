import { describe, expect, it } from "vitest";
import { InMemoryAnalyticsRepository } from "./analytics-repository.js";
import { InMemoryBoardColumnRepository } from "./board-column-repository.js";
import { InMemorySprintRepository } from "./sprint-repository.js";
import { InMemoryTaskRepository } from "./task-repository.js";
import { InMemoryUserRepository } from "./user-repository.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const BOARD_ID = "22222222-2222-2222-2222-222222222222";

describe("InMemoryAnalyticsRepository", () => {
  it("zero-fills every status, excludes epics, and groups by assignee with story point sums", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const boardColumnRepository = new InMemoryBoardColumnRepository();
    const sprintRepository = new InMemorySprintRepository();
    const userRepository = new InMemoryUserRepository();
    const repository = new InMemoryAnalyticsRepository(
      taskRepository,
      boardColumnRepository,
      sprintRepository,
      userRepository,
    );

    // Four columns at positions 0-3, matching legacyStatusForPosition's
    // clamped index-into-TASK_STATUSES mapping (see postgres-task-repository.ts).
    const todoColumn = await boardColumnRepository.create(BOARD_ID, { label: "Todo" });
    const inProgressColumn = await boardColumnRepository.create(BOARD_ID, { label: "In Progress" });
    await boardColumnRepository.create(BOARD_ID, { label: "Review" }); // left empty — exercises zero-fill
    const doneColumn = await boardColumnRepository.create(BOARD_ID, { label: "Done" });

    const alice = await userRepository.create({ name: "Alice", email: "alice@example.com", passwordHash: "h" });

    await taskRepository.create({
      title: "T1",
      workspaceId: WORKSPACE_ID,
      key: "TP-1",
      columnId: todoColumn.id,
      assigneeId: alice.id,
      storyPoints: 3,
    });
    await taskRepository.create({
      title: "T2",
      workspaceId: WORKSPACE_ID,
      key: "TP-2",
      columnId: inProgressColumn.id,
      storyPoints: 5,
    });
    await taskRepository.create({
      title: "T3",
      workspaceId: WORKSPACE_ID,
      key: "TP-3",
      columnId: doneColumn.id,
      assigneeId: alice.id,
      storyPoints: 8,
    });
    await taskRepository.create({
      title: "An epic",
      workspaceId: WORKSPACE_ID,
      key: "TP-E1",
      isEpic: true,
    });

    const data = await repository.get(WORKSPACE_ID);

    expect(data.workspaceId).toBe(WORKSPACE_ID);
    expect(data.statusCounts).toEqual([
      { status: "todo", label: "To Do", taskCount: 1 },
      { status: "in_progress", label: "In Progress", taskCount: 1 },
      { status: "review", label: "Review", taskCount: 0 },
      { status: "done", label: "Done", taskCount: 1 },
    ]);

    expect(data.byAssignee).toHaveLength(2);
    expect(data.byAssignee).toEqual(
      expect.arrayContaining([
        { assigneeId: alice.id, assigneeName: "Alice", taskCount: 2, storyPoints: 11 },
        { assigneeId: null, assigneeName: "Unassigned", taskCount: 1, storyPoints: 5 },
      ]),
    );

    // No task_events history exists in-memory — always reported as no sample.
    expect(data.leadTime).toEqual({ averageLeadTimeHours: null, sampleSize: 0 });
  });

  it("sums story points per sprint from tasks on that sprint's board, ordered by sprintIndex", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const boardColumnRepository = new InMemoryBoardColumnRepository();
    const sprintRepository = new InMemorySprintRepository();
    const userRepository = new InMemoryUserRepository();
    const repository = new InMemoryAnalyticsRepository(
      taskRepository,
      boardColumnRepository,
      sprintRepository,
      userRepository,
    );

    const sprint1BoardId = "33333333-3333-3333-3333-333333333333";
    const sprint2BoardId = "44444444-4444-4444-4444-444444444444";
    const sprint2 = await sprintRepository.create({
      workspaceId: WORKSPACE_ID,
      boardId: sprint2BoardId,
      sprintIndex: 1,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 2,
      code: "2026Q1S2",
      startDate: "2026-01-19",
      endDate: "2026-02-01",
    });
    const sprint1 = await sprintRepository.create({
      workspaceId: WORKSPACE_ID,
      boardId: sprint1BoardId,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    const sprint1Column = await boardColumnRepository.create(sprint1BoardId, { label: "Todo" });
    const sprint2Column = await boardColumnRepository.create(sprint2BoardId, { label: "Todo" });

    await taskRepository.create({
      title: "S1 task",
      workspaceId: WORKSPACE_ID,
      key: "TP-1",
      columnId: sprint1Column.id,
      storyPoints: 5,
    });
    await taskRepository.create({
      title: "S2 task A",
      workspaceId: WORKSPACE_ID,
      key: "TP-2",
      columnId: sprint2Column.id,
      storyPoints: 3,
    });
    await taskRepository.create({
      title: "S2 task B",
      workspaceId: WORKSPACE_ID,
      key: "TP-3",
      columnId: sprint2Column.id,
      storyPoints: 2,
    });

    const data = await repository.get(WORKSPACE_ID);

    expect(data.sprintPoints).toEqual([
      { sprintId: sprint1.id, sprintCode: "2026Q1S1", sprintIndex: 0, totalStoryPoints: 5 },
      { sprintId: sprint2.id, sprintCode: "2026Q1S2", sprintIndex: 1, totalStoryPoints: 5 },
    ]);
  });

  it("returns zero-count/empty data for a workspace with no tasks or sprints", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const boardColumnRepository = new InMemoryBoardColumnRepository();
    const sprintRepository = new InMemorySprintRepository();
    const userRepository = new InMemoryUserRepository();
    const repository = new InMemoryAnalyticsRepository(
      taskRepository,
      boardColumnRepository,
      sprintRepository,
      userRepository,
    );

    const data = await repository.get(WORKSPACE_ID);

    expect(data.statusCounts.every((status) => status.taskCount === 0)).toBe(true);
    expect(data.byAssignee).toEqual([]);
    expect(data.sprintPoints).toEqual([]);
    expect(data.leadTime).toEqual({ averageLeadTimeHours: null, sampleSize: 0 });
  });
});

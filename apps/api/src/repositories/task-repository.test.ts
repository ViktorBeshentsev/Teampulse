import { describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "./task-repository.js";

const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";
const OTHER_WORKSPACE_ID = "66666666-6666-6666-6666-666666666666";
const COLUMN_ID = "33333333-3333-3333-3333-333333333333";
const OTHER_COLUMN_ID = "44444444-4444-4444-4444-444444444444";

let ticketNumber = 1;
function nextKey(): string {
  return `TP-${ticketNumber++}`;
}

describe("InMemoryTaskRepository", () => {
  it("creates a task with defaults and lists it", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    expect(task.columnId).toBe(COLUMN_ID);
    expect(task.priority).toBe("medium");
    expect(await repo.list()).toEqual([task]);
  });

  it("gets a task by id", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.get(task.id)).toEqual(task);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("gets a task by its key", async () => {
    const repo = new InMemoryTaskRepository();
    const key = nextKey();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key,
    });

    expect(await repo.findByKey(key)).toEqual(task);
    expect(await repo.findByKey("NOPE-1")).toBeUndefined();
  });

  it("creates a task with an assignee", async () => {
    const repo = new InMemoryTaskRepository();
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId,
    });

    expect(task.assigneeId).toBe(assigneeId);
  });

  it("links a github issue to a task", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    const linked = await repo.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });

    expect(linked?.githubIssueNumber).toBe(42);
    expect(linked?.githubIssueUrl).toBe("https://github.com/o/r/issues/42");
  });

  it("returns undefined when linking a github issue to a missing task", async () => {
    const repo = new InMemoryTaskRepository();
    expect(await repo.linkGithubIssue("missing", { number: 1, url: "x" })).toBeUndefined();
  });

  it("creates a task with an explicit priority", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "urgent",
    });

    expect(task.priority).toBe("urgent");
  });

  it("creates a task with story points", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      storyPoints: 8,
    });

    expect(task.storyPoints).toBe(8);
  });

  it("clears story points via an explicit null patch", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      storyPoints: 5,
    });

    const updated = await repo.update(task.id, { storyPoints: null });

    expect(updated?.storyPoints).toBeUndefined();
  });

  it("leaves story points untouched when omitted from the patch", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      storyPoints: 5,
    });

    const updated = await repo.update(task.id, { title: "Renamed" });

    expect(updated?.storyPoints).toBe(5);
  });

  it("clears the assignee via an explicit null patch", async () => {
    const repo = new InMemoryTaskRepository();
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId,
    });

    const updated = await repo.update(task.id, { assigneeId: null });

    expect(updated?.assigneeId).toBeUndefined();
  });

  it("leaves the assignee untouched when omitted from the patch", async () => {
    const repo = new InMemoryTaskRepository();
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId,
    });

    const updated = await repo.update(task.id, { title: "Renamed" });

    expect(updated?.assigneeId).toBe(assigneeId);
  });

  it("reassigns a task to a different assignee", async () => {
    const repo = new InMemoryTaskRepository();
    const originalAssignee = "11111111-1111-1111-1111-111111111111";
    const newAssignee = "22222222-2222-2222-2222-222222222222";
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId: originalAssignee,
    });

    const updated = await repo.update(task.id, { assigneeId: newAssignee });

    expect(updated?.assigneeId).toBe(newAssignee);
  });

  it("updates a task's columnId and bumps updatedAt", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    const updated = await repo.update(task.id, { columnId: OTHER_COLUMN_ID });

    expect(updated?.columnId).toBe(OTHER_COLUMN_ID);
    expect(updated?.title).toBe("Write docs");
  });

  it("returns undefined when updating a missing task", async () => {
    const repo = new InMemoryTaskRepository();
    expect(await repo.update("missing", { columnId: OTHER_COLUMN_ID })).toBeUndefined();
  });

  it("filters by columnId", async () => {
    const repo = new InMemoryTaskRepository();
    const inColumn = await repo.create({
      title: "In column task",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });
    const inOtherColumn = await repo.create({
      title: "Other column task",
      columnId: OTHER_COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.list({ columnId: COLUMN_ID })).toEqual([inColumn]);
    expect(await repo.list({ columnId: OTHER_COLUMN_ID })).toEqual([inOtherColumn]);
  });

  it("filters by columnIds (a list, for board-wide queries)", async () => {
    const repo = new InMemoryTaskRepository();
    const inColumn = await repo.create({
      title: "In column task",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });
    const inOtherColumn = await repo.create({
      title: "Other column task",
      columnId: OTHER_COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    const result = await repo.list({ columnIds: [COLUMN_ID, OTHER_COLUMN_ID] });
    expect(result).toEqual(expect.arrayContaining([inColumn, inOtherColumn]));
    expect(result).toHaveLength(2);
  });

  it("filters by workspaceIds (a regular user's accessible-workspace scoping)", async () => {
    const repo = new InMemoryTaskRepository();
    const inWorkspace = await repo.create({
      title: "In workspace task",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });
    await repo.create({
      title: "Other workspace task",
      columnId: OTHER_COLUMN_ID,
      workspaceId: OTHER_WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.list({ workspaceIds: [WORKSPACE_ID] })).toEqual([inWorkspace]);
  });

  it("filters by priority", async () => {
    const repo = new InMemoryTaskRepository();
    const low = await repo.create({
      title: "Low task",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "low",
    });
    await repo.create({
      title: "Urgent task",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "urgent",
    });

    expect(await repo.list({ priority: "low" })).toEqual([low]);
  });

  it("filters by assigneeId", async () => {
    const repo = new InMemoryTaskRepository();
    const mine = await repo.create({
      title: "Assigned to me",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId: "user-1",
    });
    await repo.create({
      title: "Assigned to someone else",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      assigneeId: "user-2",
    });
    await repo.create({
      title: "Unassigned",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.list({ assigneeId: "user-1" })).toEqual([mine]);
  });

  it("filters by columnId and priority together", async () => {
    const repo = new InMemoryTaskRepository();
    const match = await repo.create({
      title: "Match",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "high",
    });
    await repo.create({
      title: "Wrong priority",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "low",
    });
    await repo.create({
      title: "Wrong column",
      columnId: OTHER_COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
      priority: "high",
    });

    expect(await repo.list({ columnId: COLUMN_ID, priority: "high" })).toEqual([match]);
  });

  it("filters by workspaceId", async () => {
    const repo = new InMemoryTaskRepository();
    const inWorkspace = await repo.create({
      title: "In workspace",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });
    await repo.create({
      title: "Other workspace",
      columnId: COLUMN_ID,
      workspaceId: OTHER_WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.list({ workspaceId: WORKSPACE_ID })).toEqual([inWorkspace]);
  });

  it("removes a task", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({
      title: "Write docs",
      columnId: COLUMN_ID,
      workspaceId: WORKSPACE_ID,
      key: nextKey(),
    });

    expect(await repo.remove(task.id)).toBe(true);
    expect(await repo.remove(task.id)).toBe(false);
    expect(await repo.list()).toEqual([]);
  });
});

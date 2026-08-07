import { describe, expect, it } from "vitest";
import { DuplicateActiveSprintError, InMemorySprintRepository } from "./sprint-repository.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_WORKSPACE_ID = "22222222-2222-2222-2222-222222222222";

function buildInput(overrides: Partial<Parameters<InMemorySprintRepository["create"]>[0]> = {}) {
  return {
    workspaceId: WORKSPACE_ID,
    boardId: crypto.randomUUID(),
    sprintIndex: 0,
    quarterLabel: "2026Q1",
    sprintNumberInQuarter: 1,
    code: "2026Q1S1",
    startDate: "2026-01-05",
    endDate: "2026-01-18",
    ...overrides,
  };
}

describe("InMemorySprintRepository.updateStatus", () => {
  it("starts a planned sprint", async () => {
    const repo = new InMemorySprintRepository();
    const sprint = await repo.create(buildInput());

    const updated = await repo.updateStatus(sprint.id, "active");

    expect(updated?.status).toBe("active");
  });

  it("throws DuplicateActiveSprintError when another sprint in the same workspace is already active", async () => {
    const repo = new InMemorySprintRepository();
    const first = await repo.create(buildInput({ sprintIndex: 0, code: "2026Q1S1" }));
    const second = await repo.create(buildInput({ sprintIndex: 1, code: "2026Q1S2" }));
    await repo.updateStatus(first.id, "active");

    await expect(repo.updateStatus(second.id, "active")).rejects.toThrow(DuplicateActiveSprintError);
    expect((await repo.get(second.id))?.status).toBe("planned");
  });

  it("allows two different workspaces to each have their own active sprint", async () => {
    const repo = new InMemorySprintRepository();
    const a = await repo.create(buildInput({ workspaceId: WORKSPACE_ID, sprintIndex: 0, code: "2026Q1S1" }));
    const b = await repo.create(buildInput({ workspaceId: OTHER_WORKSPACE_ID, sprintIndex: 0, code: "2026Q1S1" }));
    await repo.updateStatus(a.id, "active");

    const updated = await repo.updateStatus(b.id, "active");

    expect(updated?.status).toBe("active");
  });

  it("does not throw when re-setting the already-active sprint's own status", async () => {
    const repo = new InMemorySprintRepository();
    const sprint = await repo.create(buildInput());
    await repo.updateStatus(sprint.id, "active");

    await expect(repo.updateStatus(sprint.id, "completed")).resolves.toMatchObject({ status: "completed" });
  });

  it("returns undefined for a missing sprint", async () => {
    const repo = new InMemorySprintRepository();

    expect(await repo.updateStatus("missing", "active")).toBeUndefined();
  });
});

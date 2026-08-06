import { describe, expect, it } from "vitest";
import { InMemoryBoardRepository } from "./board-repository.js";

const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";
const OTHER_WORKSPACE_ID = "66666666-6666-6666-6666-666666666666";

describe("InMemoryBoardRepository", () => {
  it("creates a board at position 0 and lists it", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Main" });

    expect(board.workspaceId).toBe(WORKSPACE_ID);
    expect(board.name).toBe("Main");
    expect(board.position).toBe(0);
    expect(await repo.listByWorkspace(WORKSPACE_ID)).toEqual([board]);
  });

  it("defaults type to kanban when omitted", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Main" });

    expect(board.type).toBe("kanban");
  });

  it("respects an explicit backlog type", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Backlog", type: "backlog" });

    expect(board.type).toBe("backlog");
  });

  it("appends subsequent boards at the end of the workspace's list", async () => {
    const repo = new InMemoryBoardRepository();
    const main = await repo.create(WORKSPACE_ID, { name: "Main" });
    const backlog = await repo.create(WORKSPACE_ID, { name: "Backlog" });

    expect(main.position).toBe(0);
    expect(backlog.position).toBe(1);
    expect(await repo.listByWorkspace(WORKSPACE_ID)).toEqual([main, backlog]);
  });

  it("scopes boards to their workspace", async () => {
    const repo = new InMemoryBoardRepository();
    const inWorkspace = await repo.create(WORKSPACE_ID, { name: "Main" });
    await repo.create(OTHER_WORKSPACE_ID, { name: "Other Main" });

    expect(await repo.listByWorkspace(WORKSPACE_ID)).toEqual([inWorkspace]);
  });

  it("gets a board by id", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Main" });

    expect(await repo.get(board.id)).toEqual(board);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("updates a board's name and position", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Main" });

    const updated = await repo.update(board.id, { name: "Renamed", position: 3 });

    expect(updated?.name).toBe("Renamed");
    expect(updated?.position).toBe(3);
  });

  it("returns undefined when updating a missing board", async () => {
    const repo = new InMemoryBoardRepository();
    expect(await repo.update("missing", { name: "Renamed" })).toBeUndefined();
  });

  it("removes a board", async () => {
    const repo = new InMemoryBoardRepository();
    const board = await repo.create(WORKSPACE_ID, { name: "Main" });

    expect(await repo.remove(board.id)).toBe(true);
    expect(await repo.remove(board.id)).toBe(false);
    expect(await repo.listByWorkspace(WORKSPACE_ID)).toEqual([]);
  });
});

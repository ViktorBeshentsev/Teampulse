import { describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "./board-column-repository.js";

const BOARD_ID = "77777777-7777-7777-7777-777777777777";
const OTHER_BOARD_ID = "88888888-8888-8888-8888-888888888888";

describe("InMemoryBoardColumnRepository", () => {
  it("creates a column at position 0 and lists it", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const column = await repo.create(BOARD_ID, { label: "Todo" });

    expect(column.boardId).toBe(BOARD_ID);
    expect(column.label).toBe("Todo");
    expect(column.position).toBe(0);
    expect(await repo.listByBoard(BOARD_ID)).toEqual([column]);
  });

  it("appends subsequent columns at the end of the board's list", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const todo = await repo.create(BOARD_ID, { label: "Todo" });
    const done = await repo.create(BOARD_ID, { label: "Done" });

    expect(todo.position).toBe(0);
    expect(done.position).toBe(1);
    expect(await repo.listByBoard(BOARD_ID)).toEqual([todo, done]);
  });

  it("scopes columns to their board", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const inBoard = await repo.create(BOARD_ID, { label: "Todo" });
    await repo.create(OTHER_BOARD_ID, { label: "Other Todo" });

    expect(await repo.listByBoard(BOARD_ID)).toEqual([inBoard]);
  });

  it("gets a column by id", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const column = await repo.create(BOARD_ID, { label: "Todo" });

    expect(await repo.get(column.id)).toEqual(column);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("updates a column's label and position", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const column = await repo.create(BOARD_ID, { label: "Todo" });

    const updated = await repo.update(column.id, { label: "Renamed", position: 2 });

    expect(updated?.label).toBe("Renamed");
    expect(updated?.position).toBe(2);
  });

  it("returns undefined when updating a missing column", async () => {
    const repo = new InMemoryBoardColumnRepository();
    expect(await repo.update("missing", { label: "Renamed" })).toBeUndefined();
  });

  it("removes a column", async () => {
    const repo = new InMemoryBoardColumnRepository();
    const column = await repo.create(BOARD_ID, { label: "Todo" });

    expect(await repo.remove(column.id)).toBe(true);
    expect(await repo.remove(column.id)).toBe(false);
    expect(await repo.listByBoard(BOARD_ID)).toEqual([]);
  });
});

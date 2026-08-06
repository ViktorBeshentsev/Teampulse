import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  boardColumnsTable,
  boardsTable,
  notesTable,
  tasksTable,
  usersTable,
  workspacesTable,
} from "./drizzle-schema.js";

// Foreign-key `.references()` callbacks are resolved lazily by drizzle-orm —
// they're never invoked by ordinary CRUD queries (Postgres enforces the
// constraint itself), so this exercises them directly via getTableConfig to
// assert the typed schema actually mirrors the DDL in ./schema.ts, per the
// comment at the top of drizzle-schema.ts.
describe("drizzle-schema", () => {
  it("tasks.assigneeId references users.id, workspaceId references workspaces.id, columnId references board_columns.id", () => {
    const { foreignKeys } = getTableConfig(tasksTable);

    expect(foreignKeys).toHaveLength(3);
    const refs = foreignKeys.map((fk) => fk.reference());

    const userRef = refs.find((ref) => ref.foreignTable === usersTable);
    const workspaceRef = refs.find((ref) => ref.foreignTable === workspacesTable);
    const columnRef = refs.find((ref) => ref.foreignTable === boardColumnsTable);

    expect(userRef?.foreignColumns).toEqual([usersTable.id]);
    expect(workspaceRef?.foreignColumns).toEqual([workspacesTable.id]);
    expect(columnRef?.foreignColumns).toEqual([boardColumnsTable.id]);
  });

  it("boards.workspaceId references workspaces.id", () => {
    const { foreignKeys } = getTableConfig(boardsTable);

    expect(foreignKeys).toHaveLength(1);
    const ref = foreignKeys[0].reference();
    expect(ref.foreignTable).toBe(workspacesTable);
    expect(ref.foreignColumns).toEqual([workspacesTable.id]);
  });

  it("board_columns.boardId references boards.id", () => {
    const { foreignKeys } = getTableConfig(boardColumnsTable);

    expect(foreignKeys).toHaveLength(1);
    const ref = foreignKeys[0].reference();
    expect(ref.foreignTable).toBe(boardsTable);
    expect(ref.foreignColumns).toEqual([boardsTable.id]);
  });

  it("notes.taskId references tasks.id and notes.authorId references users.id", () => {
    const { foreignKeys } = getTableConfig(notesTable);

    expect(foreignKeys).toHaveLength(2);
    const refs = foreignKeys.map((fk) => fk.reference());

    const taskRef = refs.find((ref) => ref.foreignTable === tasksTable);
    const userRef = refs.find((ref) => ref.foreignTable === usersTable);

    expect(taskRef?.foreignColumns).toEqual([tasksTable.id]);
    expect(userRef?.foreignColumns).toEqual([usersTable.id]);
  });
});

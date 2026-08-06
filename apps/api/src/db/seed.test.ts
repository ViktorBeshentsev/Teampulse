import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const endMock = vi.fn();
const poolMock = { query: queryMock, end: endMock };
const createPoolMock = vi.fn(() => poolMock);
const runMigrationsMock = vi.fn().mockResolvedValue(undefined);

vi.mock("./pool.js", () => ({ createPool: createPoolMock }));
vi.mock("./schema.js", () => ({ runMigrations: runMigrationsMock }));

// Requires a reachable Postgres matching DATABASE_URL like the repository
// integration tests, even though every DB call here is mocked, because
// ./pool.js's default connection string is only ever read by createPool,
// which this test replaces before it can be invoked for real.
describe("seed", () => {
  beforeEach(() => {
    vi.resetModules();
    queryMock.mockReset();
    endMock.mockReset();
    createPoolMock.mockClear();
    runMigrationsMock.mockClear();
  });

  it("truncates, migrates, and seeds 5 users and 30 tasks with matching events", async () => {
    const columnRows = [{ id: "col-0" }, { id: "col-1" }, { id: "col-2" }, { id: "col-3" }];
    queryMock.mockImplementation(async (sql: unknown) => {
      if (typeof sql === "string" && sql.includes("SELECT id, next_ticket_number FROM workspaces")) {
        return { rows: [{ id: "workspace-id", next_ticket_number: 1 }] };
      }
      if (typeof sql === "string" && sql.includes("SELECT bc.id FROM board_columns")) {
        return { rows: columnRows };
      }
      return { rows: [] };
    });
    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await import("./seed.js");
    await vi.waitFor(() => expect(endMock).toHaveBeenCalledTimes(1));

    expect(runMigrationsMock).toHaveBeenCalledWith(poolMock);
    expect(queryMock.mock.calls[0][0]).toContain("TRUNCATE");

    const userInserts = queryMock.mock.calls.filter(
      (call) => typeof call[0] === "string" && call[0].includes("INSERT INTO users"),
    );
    expect(userInserts).toHaveLength(5);

    const taskInserts = queryMock.mock.calls.filter(
      (call) => typeof call[0] === "string" && call[0].includes("INSERT INTO tasks"),
    );
    expect(taskInserts).toHaveLength(30);

    const createdEvents = queryMock.mock.calls.filter(
      (call) => typeof call[0] === "string" && call[0].includes("'created'"),
    );
    expect(createdEvents).toHaveLength(30);

    // Every third task (i % 3 === 0) gets a follow-up 'updated' event: 10 of the 30.
    const updatedEvents = queryMock.mock.calls.filter(
      (call) => typeof call[0] === "string" && call[0].includes("'updated'"),
    );
    expect(updatedEvents).toHaveLength(10);

    // Every 7th task (i % 7 === 6, so the 7th task at index 6) is left unassigned.
    expect(taskInserts[6][1][5]).toBeNull();
    expect(taskInserts[0][1][5]).not.toBeNull();

    // Each user is inserted with a non-empty password_hash (4th bind param)
    // computed once via the real hashing path, so demo accounts can log in.
    for (const insert of userInserts) {
      expect(typeof insert[1][3]).toBe("string");
      expect(insert[1][3].length).toBeGreaterThan(0);
    }

    expect(consoleLogSpy).toHaveBeenCalledWith(
      'Seeded 5 users and 30 tasks in the Default workspace (key "DEF"). Demo accounts can log in with password "password123".',
    );
    consoleLogSpy.mockRestore();
  });

  it("logs the error and exits with status 1 when a query fails", async () => {
    const error = new Error("connection refused");
    queryMock.mockRejectedValueOnce(error);
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

    await import("./seed.js");
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledTimes(1));

    expect(consoleErrorSpy).toHaveBeenCalledWith(error);
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(endMock).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
    exitSpy.mockRestore();
  });
});

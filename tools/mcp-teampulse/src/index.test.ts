import { beforeAll, describe, expect, it, vi } from "vitest";
import type pg from "pg";

type ToolHandler = (input: Record<string, unknown>) => Promise<{
  content: { type: "text"; text: string }[];
  structuredContent: Record<string, unknown>;
}>;

const registeredTools = new Map<string, { config: unknown; handler: ToolHandler }>();

const connectMock = vi.fn().mockResolvedValue(undefined);
const poolMock = {} as pg.Pool;
const createPoolMock = vi.fn(() => poolMock);
const runMigrationsMock = vi.fn().mockResolvedValue(undefined);
const getTeamWorkloadMock = vi.fn().mockResolvedValue([]);
const findStaleTasksMock = vi.fn().mockResolvedValue([]);

vi.mock("./db/pool.js", () => ({ createPool: createPoolMock }));
vi.mock("./db/schema.js", () => ({ runMigrations: runMigrationsMock }));
vi.mock("./queries/workload.js", () => ({ getTeamWorkload: getTeamWorkloadMock }));
vi.mock("./queries/stale-tasks.js", () => ({ findStaleTasks: findStaleTasksMock }));

class FakeMcpServer {
  connect = connectMock;

  registerTool(name: string, config: unknown, handler: ToolHandler): void {
    registeredTools.set(name, { config, handler });
  }
}

vi.mock("@modelcontextprotocol/sdk/server/mcp.js", () => ({ McpServer: FakeMcpServer }));
vi.mock("@modelcontextprotocol/sdk/server/stdio.js", () => ({
  StdioServerTransport: class FakeStdioServerTransport {},
}));

// Requires a reachable Postgres matching DATABASE_URL like the query tests,
// even though every DB call here is mocked, because ../db/pool.js's default
// connection string is only ever read by createPool, which this test replaces.
describe("index (MCP server wiring)", () => {
  beforeAll(async () => {
    await import("./index.js");
  });

  it("creates a pool, migrates it, and connects the stdio transport on startup", () => {
    expect(createPoolMock).toHaveBeenCalledTimes(1);
    expect(runMigrationsMock).toHaveBeenCalledWith(poolMock);
    expect(connectMock).toHaveBeenCalledTimes(1);
  });

  it("registers both tools", () => {
    expect(registeredTools.has("get_team_workload")).toBe(true);
    expect(registeredTools.has("find_stale_tasks")).toBe(true);
  });

  it("get_team_workload handler delegates to getTeamWorkload and wraps the result", async () => {
    const workload = [
      { assigneeId: null, assigneeName: null, counts: { todo: 1, in_progress: 0, review: 0, done: 0 } },
    ];
    getTeamWorkloadMock.mockResolvedValueOnce(workload);

    const result = await registeredTools.get("get_team_workload")!.handler({});

    expect(getTeamWorkloadMock).toHaveBeenCalledWith(poolMock);
    expect(result.structuredContent).toEqual({ workload });
    expect(result.content).toEqual([{ type: "text", text: JSON.stringify(workload, null, 2) }]);
  });

  it("find_stale_tasks handler passes days through and wraps the result", async () => {
    const tasks = [
      { id: "1", title: "Old", status: "todo", assigneeId: null, assigneeName: null, lastEventAt: null },
    ];
    findStaleTasksMock.mockResolvedValueOnce(tasks);

    const result = await registeredTools.get("find_stale_tasks")!.handler({ days: 7 });

    expect(findStaleTasksMock).toHaveBeenCalledWith(poolMock, 7);
    expect(result.structuredContent).toEqual({ tasks });
    expect(result.content).toEqual([{ type: "text", text: JSON.stringify(tasks, null, 2) }]);
  });
});

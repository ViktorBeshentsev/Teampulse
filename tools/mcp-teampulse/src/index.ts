import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { TASK_STATUSES } from "@teampulse/shared";
import { createPool } from "./db/pool.js";
import { runMigrations } from "./db/schema.js";
import { getTeamWorkload } from "./queries/workload.js";
import { findStaleTasks } from "./queries/stale-tasks.js";

const pool = createPool();
await runMigrations(pool);

const server = new McpServer({ name: "teampulse", version: "0.1.0" });

const countsShape = Object.fromEntries(TASK_STATUSES.map((status) => [status, z.number().int()]));

server.registerTool(
  "get_team_workload",
  {
    title: "Get team workload",
    description:
      "Current task counts per assignee, broken down by status. Unassigned tasks are grouped under assigneeId: null.",
    inputSchema: {},
    outputSchema: {
      workload: z.array(
        z.object({
          assigneeId: z.string().nullable(),
          assigneeName: z.string().nullable(),
          counts: z.object(countsShape),
        }),
      ),
    },
  },
  async () => {
    const workload = await getTeamWorkload(pool);
    return {
      content: [{ type: "text", text: JSON.stringify(workload, null, 2) }],
      structuredContent: { workload },
    };
  },
);

server.registerTool(
  "find_stale_tasks",
  {
    title: "Find stale tasks",
    description: "Tasks with no task_events activity in the last N days (or none ever recorded).",
    inputSchema: { days: z.number().int().positive() },
    outputSchema: {
      tasks: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          status: z.enum(TASK_STATUSES),
          assigneeId: z.string().nullable(),
          assigneeName: z.string().nullable(),
          lastEventAt: z.string().nullable(),
        }),
      ),
    },
  },
  async ({ days }) => {
    const tasks = await findStaleTasks(pool, days);
    return {
      content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }],
      structuredContent: { tasks },
    };
  },
);

await server.connect(new StdioServerTransport());

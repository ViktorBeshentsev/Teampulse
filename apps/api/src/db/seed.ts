import { TASK_PRIORITIES, TASK_STATUSES } from "@teampulse/shared";
import { hashPassword } from "../auth/password.js";
import { createPool } from "./pool.js";
import { runMigrations } from "./schema.js";

const DEMO_PASSWORD = "password123";

const USERS = [
  { name: "Alice Johnson", email: "alice@teampulse.dev" },
  { name: "Bob Martinez", email: "bob@teampulse.dev" },
  { name: "Carol Chen", email: "carol@teampulse.dev" },
  { name: "Dave Okafor", email: "dave@teampulse.dev" },
  { name: "Erin Kowalski", email: "erin@teampulse.dev" },
];

const TASK_TITLES = [
  "Set up CI pipeline",
  "Fix login redirect bug",
  "Write onboarding docs",
  "Add pagination to task list",
  "Investigate flaky test suite",
  "Design the analytics dashboard",
  "Migrate config to env vars",
  "Add rate limiting to the API",
  "Refactor task repository interface",
  "Write integration tests for auth",
  "Support due dates on tasks",
  "Add dark mode toggle",
  "Optimize Postgres query plan",
  "Add search to the task board",
  "Set up error tracking",
  "Improve mobile layout",
  "Add keyboard shortcuts",
  "Write export-to-CSV feature",
  "Fix timezone handling in dates",
  "Add webhook support",
  "Clean up unused dependencies",
  "Add audit log viewer",
  "Improve empty-state messaging",
  "Add bulk task actions",
  "Write load test for /tasks",
  "Add task templates",
  "Fix N+1 query in workload report",
  "Add Slack notifications",
  "Write disaster recovery runbook",
  "Add task comments",
];

async function seed() {
  const pool = createPool();
  await runMigrations(pool);
  await pool.query("TRUNCATE tasks, task_events, users RESTART IDENTITY CASCADE");

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const userIds: string[] = [];
  for (const user of USERS) {
    const id = crypto.randomUUID();
    userIds.push(id);
    await pool.query("INSERT INTO users (id, name, email, password_hash) VALUES ($1, $2, $3, $4)", [
      id,
      user.name,
      user.email,
      passwordHash,
    ]);
  }

  // runMigrations() seeds a "Default" workspace (key "DEF") + "Main" board +
  // four columns (Todo/In Progress/Review/Done) the first time it runs on a
  // fresh database — reuse that instead of seeding a second workspace here.
  const { rows: workspaceRows } = await pool.query<{ id: string; next_ticket_number: number }>(
    "SELECT id, next_ticket_number FROM workspaces WHERE key = 'DEF'",
  );
  const workspace = workspaceRows[0];
  if (!workspace) {
    throw new Error("Default workspace missing — runMigrations() should have seeded it");
  }
  const { rows: columnRows } = await pool.query<{ id: string }>(
    `SELECT bc.id FROM board_columns bc
     JOIN boards b ON b.id = bc.board_id
     WHERE b.workspace_id = $1
     ORDER BY bc.position ASC`,
    [workspace.id],
  );

  const dayMs = 24 * 60 * 60 * 1000;
  let ticketNumber = workspace.next_ticket_number;

  for (let i = 0; i < TASK_TITLES.length; i++) {
    const id = crypto.randomUUID();
    const title = TASK_TITLES[i];
    const status = TASK_STATUSES[i % TASK_STATUSES.length];
    const columnId = columnRows[i % TASK_STATUSES.length].id;
    const priority = TASK_PRIORITIES[i % TASK_PRIORITIES.length];
    const assigneeId = i % 7 === 6 ? null : userIds[i % userIds.length];
    const createdAt = new Date(Date.now() - (TASK_TITLES.length - i) * dayMs);
    const key = `DEF-${ticketNumber}`;
    ticketNumber += 1;

    await pool.query(
      `INSERT INTO tasks (id, title, description, status, priority, assignee_id, workspace_id, column_id, key, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
      [
        id,
        title,
        `Details for "${title}"`,
        status,
        priority,
        assigneeId,
        workspace.id,
        columnId,
        key,
        createdAt,
      ],
    );
    await pool.query(
      `INSERT INTO task_events (task_id, event_type, payload, created_at) VALUES ($1, 'created', $2, $3)`,
      [id, JSON.stringify({ title, status, priority }), createdAt],
    );

    // Every third task gets a follow-up 'updated' event a day later, so
    // find_stale_tasks has a mix of fresh and genuinely stale tasks to report.
    if (i % 3 === 0) {
      const updatedAt = new Date(createdAt.getTime() + dayMs);
      await pool.query(
        `INSERT INTO task_events (task_id, event_type, payload, created_at) VALUES ($1, 'updated', $2, $3)`,
        [id, JSON.stringify({ status }), updatedAt],
      );
    }
  }

  await pool.query("UPDATE workspaces SET next_ticket_number = $1 WHERE id = $2", [
    ticketNumber,
    workspace.id,
  ]);

  console.log(
    `Seeded ${USERS.length} users and ${TASK_TITLES.length} tasks in the Default workspace (key "DEF"). Demo accounts can log in with password "${DEMO_PASSWORD}".`,
  );
  await pool.end();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});

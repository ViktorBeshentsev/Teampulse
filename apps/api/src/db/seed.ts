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

  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < TASK_TITLES.length; i++) {
    const id = crypto.randomUUID();
    const title = TASK_TITLES[i];
    const status = TASK_STATUSES[i % TASK_STATUSES.length];
    const priority = TASK_PRIORITIES[i % TASK_PRIORITIES.length];
    const assigneeId = i % 7 === 6 ? null : userIds[i % userIds.length];
    const createdAt = new Date(Date.now() - (TASK_TITLES.length - i) * dayMs);

    await pool.query(
      `INSERT INTO tasks (id, title, description, status, priority, assignee_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
      [id, title, `Details for "${title}"`, status, priority, assigneeId, createdAt],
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

  console.log(
    `Seeded ${USERS.length} users and ${TASK_TITLES.length} tasks. Demo accounts can log in with password "${DEMO_PASSWORD}".`,
  );
  await pool.end();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});

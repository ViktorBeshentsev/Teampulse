import { bigserial, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors the DDL in ./schema.ts, which remains the source of truth for
// migrations (run on every startup). This file exists purely to give
// drizzle-orm typed table definitions to query against.

export const usersTable = pgTable("users", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash"),
});

export const tasksTable = pgTable("tasks", {
  id: uuid("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status").notNull(),
  priority: text("priority").notNull(),
  assigneeId: uuid("assignee_id").references(() => usersTable.id),
  githubIssueNumber: integer("github_issue_number"),
  githubIssueUrl: text("github_issue_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const taskEventsTable = pgTable("task_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  taskId: uuid("task_id"),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const notesTable = pgTable("notes", {
  id: uuid("id").primaryKey(),
  taskId: uuid("task_id").references(() => tasksTable.id),
  authorId: uuid("author_id").notNull().references(() => usersTable.id),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const noteEventsTable = pgTable("note_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  noteId: uuid("note_id"),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

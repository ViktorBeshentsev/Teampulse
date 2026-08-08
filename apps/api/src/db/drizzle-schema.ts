import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { bigserial, boolean, date, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors the DDL in ./schema.ts, which remains the source of truth for
// migrations (run on every startup). This file exists purely to give
// drizzle-orm typed table definitions to query against.

export const usersTable = pgTable("users", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  avatarUrl: text("avatar_url"),
  role: text("role").notNull(),
});

export const workspacesTable = pgTable("workspaces", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  key: text("key").notNull(),
  nextTicketNumber: integer("next_ticket_number").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const boardsTable = pgTable("boards", {
  id: uuid("id").primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspacesTable.id),
  name: text("name").notNull(),
  type: text("type").notNull(),
  position: integer("position").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const boardColumnsTable = pgTable("board_columns", {
  id: uuid("id").primaryKey(),
  boardId: uuid("board_id")
    .notNull()
    .references(() => boardsTable.id),
  label: text("label").notNull(),
  position: integer("position").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const tasksTable = pgTable("tasks", {
  id: uuid("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  // Legacy status column — kept populated as a best-effort mirror of each
  // task's column position, for tools/mcp-teampulse's workload/stale-task
  // queries. No longer part of the public Task shape (see PostgresTaskRepository).
  status: text("status").notNull(),
  priority: text("priority").notNull(),
  assigneeId: uuid("assignee_id").references(() => usersTable.id),
  workspaceId: uuid("workspace_id").references(() => workspacesTable.id),
  columnId: uuid("column_id").references(() => boardColumnsTable.id),
  key: text("key"),
  storyPoints: integer("story_points"),
  githubIssueNumber: integer("github_issue_number"),
  githubIssueUrl: text("github_issue_url"),
  isEpic: boolean("is_epic").notNull(),
  parentTaskId: uuid("parent_task_id").references((): AnyPgColumn => tasksTable.id),
  epicId: uuid("epic_id").references((): AnyPgColumn => tasksTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const sprintsTable = pgTable("sprints", {
  id: uuid("id").primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspacesTable.id),
  boardId: uuid("board_id")
    .notNull()
    .references(() => boardsTable.id),
  sprintIndex: integer("sprint_index").notNull(),
  quarterLabel: text("quarter_label").notNull(),
  sprintNumberInQuarter: integer("sprint_number_in_quarter").notNull(),
  code: text("code").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  status: text("status").notNull(),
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
  authorId: uuid("author_id")
    .notNull()
    .references(() => usersTable.id),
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

export const workspaceMembersTable = pgTable("workspace_members", {
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspacesTable.id),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const workspaceInvitationsTable = pgTable("workspace_invitations", {
  id: uuid("id").primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspacesTable.id),
  invitedUserId: uuid("invited_user_id")
    .notNull()
    .references(() => usersTable.id),
  invitedByUserId: uuid("invited_by_user_id").references(() => usersTable.id),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
  promptedAt: timestamp("prompted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const notificationsTable = pgTable("notifications", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id),
  type: text("type").notNull(),
  invitationId: uuid("invitation_id").references(() => workspaceInvitationsTable.id),
  taskId: uuid("task_id").references(() => tasksTable.id),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

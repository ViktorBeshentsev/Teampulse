import { z } from "zod";
import {
  BOARD_TYPES,
  SPRINT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  USER_CREATABLE_BOARD_TYPES,
  USER_ROLES,
} from "./types.js";

export const taskStatusSchema = z.enum(TASK_STATUSES);

export const taskPrioritySchema = z.enum(TASK_PRIORITIES);

export const storyPointsSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(5),
  z.literal(8),
  z.literal(13),
  z.literal(21),
]);

export const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  assigneeId: z.string().uuid().optional(),
  columnId: z.string().uuid(),
  priority: taskPrioritySchema.optional(),
  storyPoints: storyPointsSchema.optional(),
});

export const updateTaskSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    // Nullable for the same reason as storyPoints below: omitted means
    // "don't touch it", explicit null means "unassign".
    assigneeId: z.string().uuid().nullable().optional(),
    columnId: z.string().uuid().optional(),
    priority: taskPrioritySchema.optional(),
    // Nullable (not just optional): omitting the field means "don't touch
    // it", but explicit `null` means "clear it" — an omitted key is dropped
    // entirely by JSON.stringify, so undefined alone can't carry a "clear"
    // instruction over the wire.
    storyPoints: storyPointsSchema.nullable().optional(),
    // Same omit-vs-null convention — explicit null clears a task's Epic link.
    epicId: z.string().uuid().nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

// Epics are minimal by design — no priority/assignee/story points (an epic
// never has story points, per product decision).
export const createEpicSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1).optional(),
});

export type CreateEpicInput = z.infer<typeof createEpicSchema>;

// columnId is optional — defaults to the parent task's own column server-side
// (apps/api/src/routes/subtasks.ts) if omitted.
export const createSubtaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  assigneeId: z.string().uuid().optional(),
  columnId: z.string().uuid().optional(),
  priority: taskPrioritySchema.optional(),
  storyPoints: storyPointsSchema.optional(),
});

export type CreateSubtaskInput = z.infer<typeof createSubtaskSchema>;

export const sprintStatusSchema = z.enum(SPRINT_STATUSES);

// "planned" is never a client-facing PATCH target — it's only the creation
// default and the internal auto-completion fallback never routes through
// this schema.
export const updateSprintStatusSchema = z.object({
  status: z.enum(["active", "completed"]),
});

export type UpdateSprintStatusInput = z.infer<typeof updateSprintStatusSchema>;

export const userRoleSchema = z.enum(USER_ROLES);

export const userSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  email: z.string().email(),
  createdAt: z.string(),
  avatarUrl: z.string().min(1).optional(),
  role: userRoleSchema,
});

// Not `.url()` — POST /uploads returns a relative `/uploads/xxx.png` path,
// same as how Markdown image embeds already work unvalidated as absolute.
// Nullable so a client can explicitly clear it back to unset — same
// convention assigneeId/epicId already use elsewhere.
export const updateProfileSchema = z.object({
  avatarUrl: z.string().min(1).nullable(),
});

// PATCH /users/:id/role — admin-only (see requireRole,
// apps/api/src/auth/require-role.ts).
export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const createNoteSchema = z.object({
  taskId: z.string().uuid().optional(),
  authorId: z.string().uuid().optional(),
  body: z.string().min(1),
});

export const updateNoteSchema = z.object({
  body: z.string().min(1),
});

export const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Short, uppercase workspace key used to build ticket keys (e.g. "TP" -> "TP-1").
export const workspaceKeySchema = z
  .string()
  .regex(/^[A-Z]{2,6}$/, "Key must be 2-6 uppercase letters");

export const createWorkspaceSchema = z.object({
  name: z.string().min(1),
  key: workspaceKeySchema,
});

export const updateWorkspaceSchema = z
  .object({
    name: z.string().min(1).optional(),
    key: workspaceKeySchema.optional(),
    // Same omit-vs-null convention as Task.epicId — omitted means "don't
    // touch it", explicit null clears the description.
    description: z.string().nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

// POST /workspaces/:workspaceId/invitations — admin/moderator only.
export const inviteToWorkspaceSchema = z.object({
  userId: z.string().uuid(),
});

export type InviteToWorkspaceInput = z.infer<typeof inviteToWorkspaceSchema>;

// The "+ Add quarter"/"+ Add year" actions on the Workspace Overview page —
// "quarter" extends generation by exactly one quarter, "year" jumps straight
// to next year's Q1 (skipping any quarters still remaining in between).
export const generateSprintPeriodSchema = z.object({
  unit: z.enum(["quarter", "year"]),
});

export type GenerateSprintPeriodInput = z.infer<typeof generateSprintPeriodSchema>;

export const boardTypeSchema = z.enum(BOARD_TYPES);

// "sprint" boards are never user-creatable through this endpoint — only the
// internal sprint-provisioning service creates them (bypassing this schema
// entirely, since it's server code, not parsing untrusted JSON).
export const userCreatableBoardTypeSchema = z.enum(USER_CREATABLE_BOARD_TYPES);

export const createBoardSchema = z.object({
  name: z.string().min(1),
  type: userCreatableBoardTypeSchema,
});

export const updateBoardSchema = z
  .object({
    name: z.string().min(1).optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

export const createBoardColumnSchema = z.object({
  label: z.string().min(1),
});

export const updateBoardColumnSchema = z
  .object({
    label: z.string().min(1).optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
export type CreateBoardColumnInput = z.infer<typeof createBoardColumnSchema>;
export type UpdateBoardColumnInput = z.infer<typeof updateBoardColumnSchema>;

// GET /workspaces/:workspaceId/analytics/export?format=
export const analyticsExportFormatSchema = z.enum(["xlsx", "pdf"]);

export type AnalyticsExportFormat = z.infer<typeof analyticsExportFormatSchema>;

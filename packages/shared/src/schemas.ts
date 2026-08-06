import { z } from "zod";
import { BOARD_TYPES, TASK_PRIORITIES, TASK_STATUSES } from "./types.js";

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
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

export const userSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  email: z.string().email(),
});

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
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided",
  });

export const boardTypeSchema = z.enum(BOARD_TYPES);

export const createBoardSchema = z.object({
  name: z.string().min(1),
  type: boardTypeSchema.optional(),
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
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
export type CreateBoardColumnInput = z.infer<typeof createBoardColumnSchema>;
export type UpdateBoardColumnInput = z.infer<typeof updateBoardColumnSchema>;

import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import type { MyTicket } from "@teampulse/shared";
import { createSubtaskSchema, createTaskSchema, taskPrioritySchema, updateTaskSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { accessibleWorkspaceIds, canAccessWorkspace } from "../auth/workspace-access.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import type { NotificationRepository } from "../repositories/notification-repository.js";
import type { SprintRepository } from "../repositories/sprint-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export interface TaskRouteDependencies {
  taskRepository: TaskRepository;
  boardColumnRepository: BoardColumnRepository;
  boardRepository: BoardRepository;
  workspaceRepository: WorkspaceRepository;
  sprintRepository: SprintRepository;
  userRepository: UserRepository;
  memberRepository: WorkspaceMemberRepository;
  notificationRepository: NotificationRepository;
}

export async function taskRoutes(app: FastifyInstance, deps: TaskRouteDependencies) {
  const {
    taskRepository,
    boardColumnRepository,
    boardRepository,
    workspaceRepository,
    sprintRepository,
    userRepository,
    memberRepository,
    notificationRepository,
  } = deps;

  // A task's assigneeId must reference a real, non-admin user who is already
  // a member of the task's own workspace — admins are pure overseers and are
  // never assignable, and assignment no longer implicitly grants membership
  // (see notifyNewAssignee below), so the assignee must already be a member
  // via a prior invitation or assignment. Self-assignment is always allowed
  // regardless of role/membership — only being assigned *by someone else* is
  // restricted for admins.
  async function isAssignableMember(workspaceId: string, assigneeId: string, callerId: string): Promise<boolean> {
    if (assigneeId === callerId) {
      return true;
    }
    const user = await userRepository.get(assigneeId);
    if (!user || user.role === "admin") {
      return false;
    }
    return memberRepository.isMember(workspaceId, assigneeId);
  }

  // Notifies the assignee they've been handed a task. No longer grants
  // membership as a side effect — isAssignableMember (above) now requires
  // the assignee to already be a member before a task can be assigned to
  // them at all, so this only ever fires for someone who's already in.
  // Skipped when the assignee is the caller themselves (no self-notify).
  async function notifyNewAssignee(taskId: string, assigneeId: string, callerId: string) {
    if (assigneeId === callerId) {
      return;
    }
    await notificationRepository.create({ userId: assigneeId, type: "task_assigned", taskId });
  }

  app.get("/tasks", { preHandler: requireAuth }, async (request, reply) => {
    const query = request.query as {
      boardId?: string;
      priority?: string;
      epicId?: string;
      parentTaskId?: string;
    };
    try {
      const priority = query.priority ? taskPrioritySchema.parse(query.priority) : undefined;

      if (query.boardId) {
        const board = await boardRepository.get(query.boardId);
        if (!board || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
          return reply.status(404).send({ error: "Board not found" });
        }
        const columns = await boardColumnRepository.listByBoard(query.boardId);
        return await taskRepository.list({
          columnIds: columns.map((column) => column.id),
          priority,
          epicId: query.epicId,
          parentTaskId: query.parentTaskId,
        });
      }

      if (query.epicId) {
        const epic = await taskRepository.get(query.epicId);
        if (!epic || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, epic.workspaceId))) {
          return reply.status(404).send({ error: "Epic not found" });
        }
      }
      if (query.parentTaskId) {
        const parent = await taskRepository.get(query.parentTaskId);
        if (!parent || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, parent.workspaceId))) {
          return reply.status(404).send({ error: "Parent task not found" });
        }
      }

      // No boardId given — scope to every workspace the caller can access
      // (undefined for admin/moderator = no restriction) so an unfiltered
      // list never leaks a workspace the caller isn't a member of.
      const workspaceIds = await accessibleWorkspaceIds(userRepository, memberRepository, request.user.id);
      return await taskRepository.list({
        priority,
        epicId: query.epicId,
        parentTaskId: query.parentTaskId,
        workspaceIds,
      });
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.get("/tasks/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await taskRepository.get(id);
    if (!task || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, task.workspaceId))) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return task;
  });

  app.get("/tasks/key/:key", { preHandler: requireAuth }, async (request, reply) => {
    const { key } = request.params as { key: string };
    const task = await taskRepository.findByKey(key);
    if (!task || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, task.workspaceId))) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return task;
  });

  // Resolves a task's Board without the caller already knowing it — used by
  // apps/web's generic /task/:taskId redirect page (e.g. an Epic's linked-task
  // list, a subtask's "belongs to" link) to build the canonical
  // /workspace/:key/board/:name/ticket/:key URL. 404 for a columnless task
  // (an epic) — epics aren't on any board.
  app.get("/tasks/:id/board", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await taskRepository.get(id);
    if (
      !task ||
      !task.columnId ||
      !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, task.workspaceId))
    ) {
      return reply.status(404).send({ error: "Task not found or has no board" });
    }
    const column = await boardColumnRepository.get(task.columnId);
    if (!column) {
      return reply.status(404).send({ error: "Task's column no longer exists" });
    }
    const board = await boardRepository.get(column.boardId);
    if (!board) {
      return reply.status(404).send({ error: "Column's board no longer exists" });
    }
    return board;
  });

  // The home page's "my tickets" list — every task assigned to the caller,
  // across every workspace, with enough board/workspace/sprint context to
  // group by workspace then Sprint/Backlog without an N+1 request per task.
  // assigneeId always comes from the authenticated identity, never a query
  // param — task assignment isn't a general workspace-visibility hole, since
  // assignment itself grants membership (notifyNewAssignee above) — so every
  // ticket here is guaranteed to already be in a workspace the caller can
  // access, with no separate check needed.
  app.get("/tasks/mine", { preHandler: requireAuth }, async (request) => {
    const tasks = await taskRepository.list({ assigneeId: request.user.id });

    const columnIds = [...new Set(tasks.map((task) => task.columnId).filter((id) => id !== undefined))];
    const columns = await Promise.all(columnIds.map((id) => boardColumnRepository.get(id)));
    const boardIdByColumnId = new Map(
      columns.filter((column) => column !== undefined).map((column) => [column.id, column.boardId]),
    );

    const boardIds = [...new Set(boardIdByColumnId.values())];
    const boards = await Promise.all(boardIds.map((id) => boardRepository.get(id)));
    const boardById = new Map(boards.filter((board) => board !== undefined).map((board) => [board.id, board]));

    const workspaceIds = [...new Set([...boardById.values()].map((board) => board.workspaceId))];
    const workspaces = await Promise.all(workspaceIds.map((id) => workspaceRepository.get(id)));
    const workspaceById = new Map(
      workspaces.filter((workspace) => workspace !== undefined).map((workspace) => [workspace.id, workspace]),
    );

    const sprintBoardIds = [...boardById.values()].filter((board) => board.type === "sprint").map((b) => b.id);
    const sprints = await Promise.all(sprintBoardIds.map((id) => sprintRepository.getByBoardId(id)));
    const sprintByBoardId = new Map(
      sprints.filter((sprint) => sprint !== undefined).map((sprint) => [sprint.boardId, sprint]),
    );

    const tickets: MyTicket[] = [];
    for (const task of tasks) {
      const boardId = task.columnId ? boardIdByColumnId.get(task.columnId) : undefined;
      const board = boardId ? boardById.get(boardId) : undefined;
      const workspace = board ? workspaceById.get(board.workspaceId) : undefined;
      if (!board || !workspace) {
        // A columnless task (shouldn't be assignable — epics never have an
        // assignee) or a dangling reference to an already-deleted board.
        continue;
      }
      tickets.push({ task, board, workspace, sprint: sprintByBoardId.get(board.id) ?? null });
    }
    return tickets;
  });

  app.post("/tasks", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = createTaskSchema.parse(request.body);
      const column = await boardColumnRepository.get(input.columnId);
      if (!column) {
        return reply.status(400).send({ error: "columnId does not reference an existing column" });
      }
      const board = await boardRepository.get(column.boardId);
      if (!board) {
        return reply.status(400).send({ error: "Column's board no longer exists" });
      }
      if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
        return reply.status(400).send({ error: "Column's board no longer exists" });
      }
      if (input.assigneeId && !(await isAssignableMember(board.workspaceId, input.assigneeId, request.user.id))) {
        return reply.status(400).send({ error: "assigneeId must be an existing, non-admin member of this workspace" });
      }
      const reserved = await workspaceRepository.reserveNextTicketNumber(board.workspaceId);
      if (!reserved) {
        return reply.status(400).send({ error: "Board's workspace no longer exists" });
      }
      const key = `${reserved.workspaceKey}-${reserved.number}`;
      const task = await taskRepository.create({ ...input, workspaceId: board.workspaceId, key });
      if (task.assigneeId) {
        await notifyNewAssignee(task.id, task.assigneeId, request.user.id);
      }
      return reply.status(201).send(task);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  // A subtask is a full Task row linked via parentTaskId — it shares its
  // parent's ticket-key sequence (no distinguishing prefix, unlike an epic's
  // "-E{n}"), and defaults to the parent's own columnId when the caller
  // doesn't supply one, so it starts out visually alongside its parent.
  app.post("/tasks/:id/subtasks", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = createSubtaskSchema.parse(request.body);
      const parent = await taskRepository.get(id);
      if (!parent || parent.isEpic) {
        return reply.status(404).send({ error: "Parent task not found" });
      }
      if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, parent.workspaceId))) {
        return reply.status(404).send({ error: "Parent task not found" });
      }
      const columnId = input.columnId ?? parent.columnId;
      if (!columnId) {
        return reply.status(400).send({ error: "columnId is required (parent task has none)" });
      }
      const column = await boardColumnRepository.get(columnId);
      if (!column) {
        return reply.status(400).send({ error: "columnId does not reference an existing column" });
      }
      // An explicitly-given columnId must belong to the parent's own
      // workspace — otherwise a subtask could be silently created into a
      // different (possibly inaccessible) workspace than its parent.
      const board = await boardRepository.get(column.boardId);
      if (!board || board.workspaceId !== parent.workspaceId) {
        return reply.status(400).send({ error: "columnId must belong to the parent task's own workspace" });
      }
      if (input.assigneeId && !(await isAssignableMember(parent.workspaceId, input.assigneeId, request.user.id))) {
        return reply.status(400).send({ error: "assigneeId must be an existing, non-admin member of this workspace" });
      }
      const reserved = await workspaceRepository.reserveNextTicketNumber(parent.workspaceId);
      if (!reserved) {
        return reply.status(400).send({ error: "Workspace no longer exists" });
      }
      const key = `${reserved.workspaceKey}-${reserved.number}`;
      const subtask = await taskRepository.create({
        ...input,
        columnId,
        workspaceId: parent.workspaceId,
        key,
        parentTaskId: parent.id,
      });
      if (subtask.assigneeId) {
        await notifyNewAssignee(subtask.id, subtask.assigneeId, request.user.id);
      }
      return reply.status(201).send(subtask);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  // Regular users may only move a task between columns/backlog — every
  // other field (title, description, assignee, priority, story points,
  // epic) requires admin/moderator. Enforced here rather than a blanket
  // requireRole preHandler because columnId moves (drag-and-drop,
  // MoveTaskControl) must stay reachable by every role.
  app.patch("/tasks/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateTaskSchema.parse(request.body);
      const existingTask = await taskRepository.get(id);
      if (!existingTask) {
        return reply.status(404).send({ error: "Task not found" });
      }
      const caller = await userRepository.get(request.user.id);
      // Admin bypasses membership entirely; a moderator's elevated
      // field-editing rights (below) still only apply once they're actually
      // a member of the task's workspace, same as a regular caller.
      const bypassesMembership = caller?.role === "admin";
      if (!bypassesMembership && !(await memberRepository.isMember(existingTask.workspaceId, request.user.id))) {
        return reply.status(404).send({ error: "Task not found" });
      }
      const canEditAnyField = caller?.role === "admin" || caller?.role === "moderator";
      const onlyMovesColumn = Object.keys(input).every((key) => key === "columnId");
      if (!canEditAnyField && !onlyMovesColumn) {
        return reply.status(403).send({ error: "Forbidden" });
      }
      if (input.columnId !== undefined) {
        const column = await boardColumnRepository.get(input.columnId);
        if (!column) {
          return reply.status(400).send({ error: "columnId does not reference an existing column" });
        }
        // Same workspace-match integrity check as subtask creation above —
        // a regular user's only writable field is columnId, so without this
        // they could silently relocate a task into a different workspace.
        const board = await boardRepository.get(column.boardId);
        if (!board || board.workspaceId !== existingTask.workspaceId) {
          return reply.status(400).send({ error: "columnId must belong to the task's own workspace" });
        }
      }
      if (
        input.assigneeId &&
        !(await isAssignableMember(existingTask.workspaceId, input.assigneeId, request.user.id))
      ) {
        return reply.status(400).send({ error: "assigneeId must be an existing, non-admin member of this workspace" });
      }
      const task = await taskRepository.update(id, input);
      if (!task) {
        return reply.status(404).send({ error: "Task not found" });
      }
      if (
        input.assigneeId &&
        input.assigneeId !== existingTask.assigneeId &&
        input.assigneeId === task.assigneeId
      ) {
        await notifyNewAssignee(task.id, input.assigneeId, request.user.id);
      }
      return task;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete(
    "/tasks/:id",
    { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const existing = await taskRepository.get(id);
      if (
        !existing ||
        !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, existing.workspaceId))
      ) {
        return reply.status(404).send({ error: "Task not found" });
      }
      const removed = await taskRepository.remove(id);
      if (!removed) {
        return reply.status(404).send({ error: "Task not found" });
      }
      return reply.status(204).send();
    },
  );
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}

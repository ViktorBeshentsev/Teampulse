import type {
  AnalyticsAssigneeBreakdown,
  AnalyticsData,
  AnalyticsLeadTime,
  AnalyticsSprintPoints,
  AnalyticsStatusCount,
  TaskStatus,
} from "@teampulse/shared";
import { TASK_STATUSES } from "@teampulse/shared";
import type { BoardColumnRepository } from "./board-column-repository.js";
import type { SprintRepository } from "./sprint-repository.js";
import type { TaskRepository } from "./task-repository.js";
import type { UserRepository } from "./user-repository.js";

export interface AnalyticsRepository {
  get(workspaceId: string): Promise<AnalyticsData>;
}

// Display labels for the legacy TASK_STATUSES enum — shared with
// PostgresAnalyticsRepository so both implementations render the same text.
export const ANALYTICS_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

// Mirrors PostgresTaskRepository's legacyStatusForPosition
// (apps/api/src/repositories/postgres-task-repository.ts) — the public Task
// type has no `status` field (it's a Postgres-only legacy mirror), so this
// in-memory repository re-derives it from each task's column position on its
// board. Kept in sync manually; if that formula ever changes, update this too.
function legacyStatusForPosition(position: number): TaskStatus {
  const clamped = Math.min(Math.max(position, 0), TASK_STATUSES.length - 1);
  return TASK_STATUSES[clamped];
}

// Computed purely from the other in-memory repositories' own state —
// analytics is a derived view, not backed by its own table. Lead time always
// reports sampleSize: 0 here: none of the in-memory repositories track a
// task_events history, so the real ToDo->Done walk (see
// PostgresAnalyticsRepository) can't be reproduced. Full lead-time
// correctness is covered by postgres-analytics-repository.test.ts against a
// real Postgres instead.
export class InMemoryAnalyticsRepository implements AnalyticsRepository {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly boardColumnRepository: BoardColumnRepository,
    private readonly sprintRepository: SprintRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async get(workspaceId: string): Promise<AnalyticsData> {
    const tasks = await this.taskRepository.list({ workspaceId, isEpic: false });

    const columnPositionCache = new Map<string, number>();
    const columnPosition = async (columnId: string): Promise<number> => {
      let position = columnPositionCache.get(columnId);
      if (position === undefined) {
        position = (await this.boardColumnRepository.get(columnId))?.position ?? 0;
        columnPositionCache.set(columnId, position);
      }
      return position;
    };

    const statusCounts = new Map<TaskStatus, number>(TASK_STATUSES.map((status) => [status, 0]));
    for (const task of tasks) {
      const status = task.columnId ? legacyStatusForPosition(await columnPosition(task.columnId)) : TASK_STATUSES[0];
      statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    }

    const assigneeBuckets = new Map<
      string,
      { assigneeId: string | null; taskCount: number; storyPoints: number }
    >();
    for (const task of tasks) {
      const bucketKey = task.assigneeId ?? "__unassigned__";
      const bucket = assigneeBuckets.get(bucketKey) ?? {
        assigneeId: task.assigneeId ?? null,
        taskCount: 0,
        storyPoints: 0,
      };
      bucket.taskCount += 1;
      bucket.storyPoints += task.storyPoints ?? 0;
      assigneeBuckets.set(bucketKey, bucket);
    }
    const byAssignee: AnalyticsAssigneeBreakdown[] = [];
    for (const bucket of assigneeBuckets.values()) {
      const assigneeName = bucket.assigneeId
        ? ((await this.userRepository.get(bucket.assigneeId))?.name ?? "Unknown user")
        : "Unassigned";
      byAssignee.push({
        assigneeId: bucket.assigneeId,
        assigneeName,
        taskCount: bucket.taskCount,
        storyPoints: bucket.storyPoints,
      });
    }
    byAssignee.sort((a, b) => b.taskCount - a.taskCount);

    const sprints = await this.sprintRepository.listByWorkspace(workspaceId);
    const sprintPoints: AnalyticsSprintPoints[] = [];
    for (const sprint of sprints) {
      const columns = await this.boardColumnRepository.listByBoard(sprint.boardId);
      const columnIds = new Set(columns.map((column) => column.id));
      const totalStoryPoints = tasks
        .filter((task) => task.columnId && columnIds.has(task.columnId))
        .reduce((sum, task) => sum + (task.storyPoints ?? 0), 0);
      sprintPoints.push({
        sprintId: sprint.id,
        sprintCode: sprint.code,
        sprintIndex: sprint.sprintIndex,
        totalStoryPoints,
      });
    }
    sprintPoints.sort((a, b) => a.sprintIndex - b.sprintIndex);

    const leadTime: AnalyticsLeadTime = { averageLeadTimeHours: null, sampleSize: 0 };

    const statusCountList: AnalyticsStatusCount[] = TASK_STATUSES.map((status) => ({
      status,
      label: ANALYTICS_STATUS_LABELS[status],
      taskCount: statusCounts.get(status) ?? 0,
    }));

    return {
      workspaceId,
      generatedAt: new Date().toISOString(),
      statusCounts: statusCountList,
      byAssignee,
      sprintPoints,
      leadTime,
    };
  }
}

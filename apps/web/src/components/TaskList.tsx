import { useState } from "react";
import { TASK_PRIORITIES, TASK_STATUSES } from "@teampulse/shared";
import type { Task, TaskPriority, TaskStatus } from "@teampulse/shared";
import { useDeleteTask, useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import { STATUS_COLORS } from "../statusColors";
import { PRIORITY_COLORS } from "../priorityColors";
import NotesSection from "./NotesSection";

interface TaskListProps {
  tasks: Task[];
}

function GithubIntegration({ task }: { task: Task }) {
  const createIssue = useCreateGithubIssue();
  const prStatusQuery = usePrStatus(task.id, Boolean(task.githubIssueNumber));

  if (!task.githubIssueNumber) {
    return (
      <button
        className="github-issue-button"
        onClick={() => createIssue.mutate(task.id)}
        disabled={createIssue.isPending}
      >
        {createIssue.isPending ? "Creating issue…" : "Create issue"}
      </button>
    );
  }

  return (
    <div className="github-issue-info">
      <a href={task.githubIssueUrl} target="_blank" rel="noreferrer">
        #{task.githubIssueNumber}
      </a>
      {prStatusQuery.data && (
        <a
          className={`pr-status-badge pr-status-${prStatusQuery.data.state}`}
          href={prStatusQuery.data.url}
          target="_blank"
          rel="noreferrer"
        >
          PR {prStatusQuery.data.state}
        </a>
      )}
    </div>
  );
}

function TaskList({ tasks }: TaskListProps) {
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const usersQuery = useUsers();
  const [notesTaskId, setNotesTaskId] = useState<string | null>(null);

  if (tasks.length === 0) {
    return <p className="task-list-empty">No tasks yet.</p>;
  }

  const assigneeName = (assigneeId?: string) =>
    usersQuery.data?.find((user) => user.id === assigneeId)?.name;

  return (
    <>
      <ul className="task-list">
        {tasks.map((task) => (
          <li key={task.id} className="task-item">
            <div className="task-item-main">
              <span className="task-title">{task.title}</span>
              {task.description && <span className="task-description">{task.description}</span>}
              {task.assigneeId && <span className="task-assignee">{assigneeName(task.assigneeId)}</span>}
            </div>
            <select
              className="status-select"
              value={task.status}
              style={{ backgroundColor: STATUS_COLORS[task.status], color: "#fff" }}
              onChange={(event) =>
                updateTask.mutate({ id: task.id, input: { status: event.target.value as TaskStatus } })
              }
            >
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status} style={{ backgroundColor: STATUS_COLORS[status], color: "#fff" }}>
                  {status.replace("_", " ")}
                </option>
              ))}
            </select>
            <select
              className="priority-select"
              value={task.priority}
              style={{ backgroundColor: PRIORITY_COLORS[task.priority], color: "#fff" }}
              onChange={(event) =>
                updateTask.mutate({ id: task.id, input: { priority: event.target.value as TaskPriority } })
              }
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority} style={{ backgroundColor: PRIORITY_COLORS[priority], color: "#fff" }}>
                  {priority}
                </option>
              ))}
            </select>
            <GithubIntegration task={task} />
            <button onClick={() => setNotesTaskId(task.id)}>Notes</button>
            <button onClick={() => deleteTask.mutate(task.id)} disabled={deleteTask.isPending}>
              Delete
            </button>
          </li>
        ))}
      </ul>
      {notesTaskId && <NotesSection taskId={notesTaskId} onClose={() => setNotesTaskId(null)} />}
    </>
  );
}

export default TaskList;

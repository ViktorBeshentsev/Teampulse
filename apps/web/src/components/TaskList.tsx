import { TASK_PRIORITIES, TASK_STATUSES } from "@teampulse/shared";
import type { Task, TaskPriority, TaskStatus } from "@teampulse/shared";
import { useDeleteTask, useUpdateTask } from "../hooks/useTasks";
import { STATUS_COLORS } from "../statusColors";
import { PRIORITY_COLORS } from "../priorityColors";

interface TaskListProps {
  tasks: Task[];
}

function TaskList({ tasks }: TaskListProps) {
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  if (tasks.length === 0) {
    return <p className="task-list-empty">No tasks yet.</p>;
  }

  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li key={task.id} className="task-item">
          <div className="task-item-main">
            <span className="task-title">{task.title}</span>
            {task.description && <span className="task-description">{task.description}</span>}
            {task.assignee && <span className="task-assignee">{task.assignee}</span>}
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
          <button onClick={() => deleteTask.mutate(task.id)} disabled={deleteTask.isPending}>
            Delete
          </button>
        </li>
      ))}
    </ul>
  );
}

export default TaskList;

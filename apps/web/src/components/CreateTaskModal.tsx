import { useState } from "react";
import type { FormEvent } from "react";
import { TASK_PRIORITIES, TASK_STATUSES } from "@teampulse/shared";
import type { TaskPriority, TaskStatus } from "@teampulse/shared";
import { useCreateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { STATUS_COLORS } from "../statusColors";
import { PRIORITY_COLORS } from "../priorityColors";
import Modal from "./Modal";

interface CreateTaskModalProps {
  onClose: () => void;
}

function CreateTaskModal({ onClose }: CreateTaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const createTask = useCreateTask();
  const usersQuery = useUsers();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    createTask.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId || undefined,
        status,
        priority,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal onClose={onClose}>
      <form className="task-form" onSubmit={handleSubmit}>
        <h2>New task</h2>
        <label htmlFor="task-title">Title</label>
        <input
          id="task-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
          required
        />
        <label htmlFor="task-description">Description</label>
        <textarea
          id="task-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <label htmlFor="task-assignee">Assignee</label>
        <select
          id="task-assignee"
          value={assigneeId}
          onChange={(event) => setAssigneeId(event.target.value)}
        >
          <option value="">Unassigned</option>
          {usersQuery.data?.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
        <label htmlFor="task-status">Status</label>
        <select
          id="task-status"
          className="status-select"
          value={status}
          style={{ backgroundColor: STATUS_COLORS[status], color: "#fff" }}
          onChange={(event) => setStatus(event.target.value as TaskStatus)}
        >
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s} style={{ backgroundColor: STATUS_COLORS[s], color: "#fff" }}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <label htmlFor="task-priority">Priority</label>
        <select
          id="task-priority"
          className="priority-select"
          value={priority}
          style={{ backgroundColor: PRIORITY_COLORS[priority], color: "#fff" }}
          onChange={(event) => setPriority(event.target.value as TaskPriority)}
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p} style={{ backgroundColor: PRIORITY_COLORS[p], color: "#fff" }}>
              {p}
            </option>
          ))}
        </select>
        <div className="task-form-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={createTask.isPending}>
            {createTask.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateTaskModal;

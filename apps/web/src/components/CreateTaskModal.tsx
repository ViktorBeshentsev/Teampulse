import { useState } from "react";
import type { FormEvent } from "react";
import { TASK_PRIORITIES, TASK_STATUSES } from "@teampulse/shared";
import type { TaskPriority, TaskStatus } from "@teampulse/shared";
import { useCreateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { STATUS_BADGE_CLASSES } from "../statusColors";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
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

  const inputClasses = "rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-primary focus:outline-none";

  return (
    <Modal onClose={onClose}>
      <form className="flex w-80 flex-col gap-3" onSubmit={handleSubmit}>
        <h2 className="text-lg font-semibold text-ink">New task</h2>

        <label htmlFor="task-title" className="text-xs font-medium text-slate-600">
          Title
        </label>
        <input
          id="task-title"
          className={inputClasses}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
          required
        />

        <label htmlFor="task-description" className="text-xs font-medium text-slate-600">
          Description
        </label>
        <textarea
          id="task-description"
          className={`${inputClasses} min-h-16`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <label htmlFor="task-assignee" className="text-xs font-medium text-slate-600">
          Assignee
        </label>
        <select
          id="task-assignee"
          className={inputClasses}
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

        <label htmlFor="task-status" className="text-xs font-medium text-slate-600">
          Status
        </label>
        <div className="flex items-center gap-2">
          <select
            id="task-status"
            className={`${inputClasses} capitalize`}
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </select>
          <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE_CLASSES[status]}`}>
            {status.replace("_", " ")}
          </span>
        </div>

        <label htmlFor="task-priority" className="text-xs font-medium text-slate-600">
          Priority
        </label>
        <div className="flex items-center gap-2">
          <select
            id="task-priority"
            className={`${inputClasses} capitalize`}
            value={priority}
            onChange={(event) => setPriority(event.target.value as TaskPriority)}
          >
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[priority]}`}>
            {priority}
          </span>
        </div>

        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            className="rounded px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            disabled={createTask.isPending}
          >
            {createTask.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateTaskModal;

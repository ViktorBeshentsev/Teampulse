import { useState } from "react";
import type { FormEvent } from "react";
import { STORY_POINT_VALUES, TASK_PRIORITIES } from "@teampulse/shared";
import type { BoardColumn, StoryPoints, TaskPriority } from "@teampulse/shared";
import { useCreateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import Modal from "./Modal";

interface CreateTaskModalProps {
  columns: BoardColumn[];
  onClose: () => void;
}

function CreateTaskModal({ columns, onClose }: CreateTaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [storyPoints, setStoryPoints] = useState<StoryPoints | undefined>(undefined);
  const createTask = useCreateTask();
  const usersQuery = useUsers();

  // A new ticket always lands in the board's first column (Todo for a Kanban
  // board, the sole implicit column for a Backlog board) — there's no column
  // picker here, by design: creating a task directly into an arbitrary
  // later-stage column isn't something this app supports.
  const columnId = columns[0]?.id ?? "";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !columnId) {
      return;
    }
    createTask.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId || undefined,
        columnId,
        priority,
        storyPoints,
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

        <label htmlFor="task-priority" className="text-xs font-medium text-slate-600">
          Priority
        </label>
        <select
          id="task-priority"
          className={`rounded px-2 py-1.5 text-sm font-medium capitalize focus:outline-none ${PRIORITY_BADGE_CLASSES[priority]}`}
          value={priority}
          onChange={(event) => setPriority(event.target.value as TaskPriority)}
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <label htmlFor="task-story-points" className="text-xs font-medium text-slate-600">
          Story points
        </label>
        <select
          id="task-story-points"
          className={inputClasses}
          value={storyPoints ?? ""}
          onChange={(event) =>
            setStoryPoints(event.target.value === "" ? undefined : (Number(event.target.value) as StoryPoints))
          }
        >
          <option value="">None</option>
          {STORY_POINT_VALUES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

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

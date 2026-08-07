import { useState } from "react";
import type { FormEvent } from "react";
import { STORY_POINT_VALUES, TASK_PRIORITIES } from "@teampulse/shared";
import type { StoryPoints, TaskPriority } from "@teampulse/shared";
import { useCreateSubtask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import MarkdownEditor from "./MarkdownEditor";
import Modal from "./Modal";

interface CreateSubtaskModalProps {
  parentTaskId: string;
  onClose: () => void;
}

// Near-identical to CreateTaskModal, minus the column picker entirely — a
// subtask defaults to its parent's own column server-side when none is
// given (see POST /tasks/:id/subtasks), so this form never needs one.
function CreateSubtaskModal({ parentTaskId, onClose }: CreateSubtaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [storyPoints, setStoryPoints] = useState<StoryPoints | undefined>(undefined);
  const createSubtask = useCreateSubtask(parentTaskId);
  const usersQuery = useUsers();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    createSubtask.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId || undefined,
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
        <h2 className="text-lg font-semibold text-ink">New subtask</h2>

        <label htmlFor="subtask-title" className="text-xs font-medium text-slate-600">
          Title
        </label>
        <input
          id="subtask-title"
          className={inputClasses}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
          required
        />

        <label className="text-xs font-medium text-slate-600">Description</label>
        <MarkdownEditor value={description} onChange={setDescription} placeholder="Add a description" />

        <label htmlFor="subtask-assignee" className="text-xs font-medium text-slate-600">
          Assignee
        </label>
        <select
          id="subtask-assignee"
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

        <label htmlFor="subtask-priority" className="text-xs font-medium text-slate-600">
          Priority
        </label>
        <select
          id="subtask-priority"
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

        <label htmlFor="subtask-story-points" className="text-xs font-medium text-slate-600">
          Story points
        </label>
        <select
          id="subtask-story-points"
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
            disabled={createSubtask.isPending}
          >
            {createSubtask.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateSubtaskModal;

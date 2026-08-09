import { useState } from "react";
import type { FormEvent } from "react";
import { useCreateEpic } from "../hooks/useEpics";
import MarkdownEditor from "./MarkdownEditor";
import Modal from "./Modal";

interface CreateEpicModalProps {
  workspaceId: string;
  onClose: () => void;
}

// Deliberately minimal compared to CreateTaskModal — no assignee, priority,
// or story points (an epic never has story points, and stays a "big
// container" rather than a workflow item, by product decision).
function CreateEpicModal({ workspaceId, onClose }: CreateEpicModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const createEpic = useCreateEpic(workspaceId);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    createEpic.mutate(
      { title: title.trim(), description: description.trim() || undefined },
      { onSuccess: onClose },
    );
  };

  const inputClasses =
    "rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-ink focus:border-primary focus:outline-none";

  return (
    <Modal onClose={onClose}>
      <form className="flex w-80 flex-col gap-3" onSubmit={handleSubmit}>
        <h2 className="text-lg font-semibold text-ink">New epic</h2>

        <label htmlFor="epic-title" className="text-xs font-medium text-slate-600">
          Title
        </label>
        <input
          id="epic-title"
          className={inputClasses}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
          required
        />

        <label className="text-xs font-medium text-slate-600">Description</label>
        <MarkdownEditor value={description} onChange={setDescription} placeholder="Add a description" />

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
            disabled={createEpic.isPending}
          >
            {createEpic.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateEpicModal;

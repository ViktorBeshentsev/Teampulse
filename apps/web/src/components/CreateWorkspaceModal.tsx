import { useState } from "react";
import type { FormEvent } from "react";
import type { Workspace } from "@teampulse/shared";
import { useCreateWorkspace } from "../hooks/useWorkspaces";
import Modal from "./Modal";

interface CreateWorkspaceModalProps {
  onClose: () => void;
  onCreated: (workspace: Workspace) => void;
}

const KEY_PATTERN = /^[A-Z]{2,6}$/;

function CreateWorkspaceModal({ onClose, onCreated }: CreateWorkspaceModalProps) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const createWorkspace = useCreateWorkspace();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (!KEY_PATTERN.test(key)) {
      setError("Key must be 2-6 uppercase letters.");
      return;
    }
    createWorkspace.mutate(
      { name: name.trim(), key },
      {
        onSuccess: (workspace) => onCreated(workspace),
        onError: () => setError("That key is already in use."),
      },
    );
  };

  const inputClasses =
    "rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-ink focus:border-primary focus:outline-none";

  return (
    <Modal onClose={onClose}>
      <form className="flex w-80 flex-col gap-3" onSubmit={handleSubmit}>
        <h2 className="text-lg font-semibold text-ink">New workspace</h2>
        {error && <p className="text-sm text-danger">{error}</p>}

        <label htmlFor="workspace-name" className="text-xs font-medium text-slate-600">
          Name
        </label>
        <input
          id="workspace-name"
          className={inputClasses}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
          required
        />

        <label htmlFor="workspace-key" className="text-xs font-medium text-slate-600">
          Key (2-6 uppercase letters, e.g. "TP")
        </label>
        <input
          id="workspace-key"
          className={`${inputClasses} uppercase`}
          value={key}
          onChange={(event) => setKey(event.target.value.toUpperCase())}
          required
        />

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
            disabled={createWorkspace.isPending}
          >
            {createWorkspace.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateWorkspaceModal;

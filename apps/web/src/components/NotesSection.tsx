import { useState } from "react";
import type { FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { Pencil, Trash2 } from "lucide-react";
import type { Note } from "@teampulse/shared";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUsers } from "../hooks/useUsers";
import { useCurrentUser } from "../hooks/useAuth";

interface NotesSectionProps {
  taskId: string;
}

interface NoteItemProps {
  note: Note;
  authorName?: string;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function NoteItem({ note, authorName }: NoteItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const handleSave = () => {
    if (!body.trim()) {
      return;
    }
    updateNote.mutate(
      { id: note.id, input: { body: body.trim() } },
      { onSuccess: () => setIsEditing(false) },
    );
  };

  if (isEditing) {
    return (
      <li className="flex flex-col gap-2 rounded-md border border-slate-200 p-3">
        <textarea
          className="min-h-16 w-full rounded border border-slate-300 p-2 text-sm"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <button
            className="rounded bg-primary px-3 py-1 text-xs font-medium text-white disabled:opacity-60"
            onClick={handleSave}
            disabled={updateNote.isPending}
          >
            {updateNote.isPending ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className="rounded px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
            onClick={() => {
              setBody(note.body);
              setIsEditing(false);
            }}
          >
            Cancel
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-light/40 text-xs font-semibold text-primary-dark">
        {authorName ? initials(authorName) : "?"}
      </span>
      <div className="flex-1 rounded-md border border-slate-200 p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            {authorName && <span className="text-sm font-semibold text-ink">{authorName}</span>}
            <span className="text-xs text-slate-400">{note.createdAt ? new Date(note.createdAt).toLocaleString() : ""}</span>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              aria-label="Edit"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              onClick={() => setIsEditing(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Delete"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-danger"
              onClick={() => deleteNote.mutate(note.id)}
              disabled={deleteNote.isPending}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="prose prose-sm max-w-none text-sm text-slate-700">
          <ReactMarkdown>{note.body}</ReactMarkdown>
        </div>
      </div>
    </li>
  );
}

function NotesSection({ taskId }: NotesSectionProps) {
  const notesQuery = useNotes(taskId);
  const usersQuery = useUsers();
  const createNote = useCreateNote();
  const { data: currentUser } = useCurrentUser();
  const [body, setBody] = useState("");

  const authorName = (id: string) => usersQuery.data?.find((user) => user.id === id)?.name;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!currentUser || !body.trim()) {
      return;
    }
    createNote.mutate(
      { taskId, body: body.trim() },
      { onSuccess: () => setBody("") },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-ink">Notes</h2>
      {notesQuery.isLoading && <p className="text-sm text-slate-400">Loading notes…</p>}
      {notesQuery.data?.length === 0 && <p className="text-sm text-slate-400">No notes yet.</p>}
      <ul className="flex flex-col gap-3">
        {notesQuery.data?.map((note) => (
          <NoteItem key={note.id} note={note} authorName={authorName(note.authorId)} />
        ))}
      </ul>
      <form className="flex flex-col gap-2 border-t border-slate-200 pt-4" onSubmit={handleSubmit}>
        {currentUser && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-light/40 text-[10px] font-semibold text-primary-dark">
              {initials(currentUser.name)}
            </span>
            Commenting as {currentUser.name}
          </div>
        )}
        <label htmlFor="note-body" className="text-xs font-medium text-slate-600">
          Note (Markdown)
        </label>
        <textarea
          id="note-body"
          className="min-h-20 rounded border border-slate-300 p-2 text-sm"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={!currentUser}
          required
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            disabled={createNote.isPending || !currentUser}
          >
            {createNote.isPending ? "Adding…" : "Add note"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default NotesSection;

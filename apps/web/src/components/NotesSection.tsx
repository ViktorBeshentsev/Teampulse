import { useState } from "react";
import type { FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import type { Note } from "@teampulse/shared";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUsers } from "../hooks/useUsers";
import Modal from "./Modal";

interface NotesSectionProps {
  taskId: string;
  onClose: () => void;
}

interface NoteItemProps {
  note: Note;
  authorName?: string;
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
      <li className="note-item">
        <textarea
          className="note-edit-textarea"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          autoFocus
        />
        <div className="note-item-actions">
          <button onClick={handleSave} disabled={updateNote.isPending}>
            {updateNote.isPending ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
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
    <li className="note-item">
      {authorName && <span className="note-author">{authorName}</span>}
      <div className="note-body">
        <ReactMarkdown>{note.body}</ReactMarkdown>
      </div>
      <div className="note-item-actions">
        <button onClick={() => setIsEditing(true)}>Edit</button>
        <button onClick={() => deleteNote.mutate(note.id)} disabled={deleteNote.isPending}>
          Delete
        </button>
      </div>
    </li>
  );
}

function NotesSection({ taskId, onClose }: NotesSectionProps) {
  const notesQuery = useNotes(taskId);
  const usersQuery = useUsers();
  const createNote = useCreateNote();
  const [authorId, setAuthorId] = useState("");
  const [body, setBody] = useState("");

  const authorName = (id: string) => usersQuery.data?.find((user) => user.id === id)?.name;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!authorId || !body.trim()) {
      return;
    }
    createNote.mutate(
      { taskId, authorId, body: body.trim() },
      { onSuccess: () => setBody("") },
    );
  };

  return (
    <Modal onClose={onClose}>
      <div className="notes-section">
        <h2>Notes</h2>
        {notesQuery.isLoading && <p>Loading notes…</p>}
        {notesQuery.data?.length === 0 && <p className="notes-empty">No notes yet.</p>}
        <ul className="note-list">
          {notesQuery.data?.map((note) => (
            <NoteItem key={note.id} note={note} authorName={authorName(note.authorId)} />
          ))}
        </ul>
        <form className="note-form" onSubmit={handleSubmit}>
          <label htmlFor="note-author">Author</label>
          <select
            id="note-author"
            value={authorId}
            onChange={(event) => setAuthorId(event.target.value)}
            required
          >
            <option value="">Select author</option>
            {usersQuery.data?.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
          <label htmlFor="note-body">Note (Markdown)</label>
          <textarea
            id="note-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
          />
          <div className="note-form-actions">
            <button type="submit" disabled={createNote.isPending}>
              {createNote.isPending ? "Adding…" : "Add note"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default NotesSection;

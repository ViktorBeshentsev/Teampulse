import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useTask, useTaskByKey, useTasks, useUpdateTask } from "../hooks/useTasks";
import MarkdownEditor from "../components/MarkdownEditor";

// An epic is just a Task row (isEpic: true), so editing its title/description
// reuses the exact same useUpdateTask()/PATCH /tasks/:id path TaskDetailPanel
// already uses for a regular task's description. Resolves epicKey -> id via
// useTaskByKey, then switches to useTask(id) for the actual render/edit —
// useTaskByKey deliberately sits outside useUpdateTask's cache-patching (see
// hooks/useTasks.ts), so rendering straight off it would show stale data
// after a save, same reasoning as TaskDetailPage.
function EpicDetailPage() {
  const { workspaceKey, epicKey } = useParams<{ workspaceKey: string; epicKey: string }>();
  const navigate = useNavigate();
  const epicLookup = useTaskByKey(epicKey);
  const resolvedEpicId = epicLookup.data?.id;
  const epicQuery = useTask(resolvedEpicId);
  const epic = epicQuery.data;
  const linkedTasksQuery = useTasks(undefined, undefined, epic?.id);
  const updateTask = useUpdateTask();

  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");

  if (!workspaceKey || !epicKey) {
    return null;
  }

  const isLoading = epicLookup.isLoading || (Boolean(resolvedEpicId) && epicQuery.isLoading);
  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading epic…</p>;
  }

  if (epicLookup.isError || !epicLookup.data || epicQuery.isError || !epic) {
    return <p className="text-sm text-danger">Epic not found.</p>;
  }

  const startEditingDescription = () => {
    setDescriptionDraft(epic.description ?? "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    const trimmed = descriptionDraft.trim();
    if (!trimmed) {
      return;
    }
    updateTask.mutate(
      { id: epic.id, input: { description: trimmed } },
      { onSuccess: () => setIsEditingDescription(false) },
    );
  };

  const backToEpics = () => navigate(`/workspace/${encodeURIComponent(workspaceKey)}/epics`);
  const openTask = (taskId: string) => navigate(`/task/${taskId}`);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <button
        type="button"
        className="flex items-center gap-1 self-start text-sm text-slate-500 hover:text-slate-700"
        onClick={backToEpics}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to epics
      </button>

      <div>
        <p className="text-xs font-semibold text-slate-400">{epic.key}</p>
        <h2 className="text-lg font-semibold text-ink">{epic.title}</h2>
      </div>

      <div className="mt-2">
        {isEditingDescription ? (
          <div className="flex flex-col gap-2">
            <MarkdownEditor
              value={descriptionDraft}
              onChange={setDescriptionDraft}
              placeholder="Add a description"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded bg-primary px-3 py-1 text-xs font-medium text-white disabled:opacity-60"
                onClick={handleSaveDescription}
                disabled={updateTask.isPending}
              >
                {updateTask.isPending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="rounded px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                onClick={() => setIsEditingDescription(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : epic.description ? (
          <div className="group flex items-start justify-between gap-2">
            <div className="prose prose-sm max-w-none text-sm text-slate-700">
              <ReactMarkdown>{epic.description}</ReactMarkdown>
            </div>
            <button
              type="button"
              aria-label="Edit description"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              onClick={startEditingDescription}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="text-sm text-slate-400 hover:text-primary"
            onClick={startEditingDescription}
          >
            + Add description
          </button>
        )}
      </div>

      <div className="mt-6 border-t border-slate-200 pt-4">
        <h3 className="mb-2 text-sm font-semibold text-ink">Tasks in this epic</h3>
        {linkedTasksQuery.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
        {linkedTasksQuery.data?.length === 0 && (
          <p className="text-sm text-slate-500">No tasks linked to this epic yet.</p>
        )}
        {linkedTasksQuery.data && linkedTasksQuery.data.length > 0 && (
          <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {linkedTasksQuery.data.map((task) => (
              <div
                key={task.id}
                role="button"
                tabIndex={0}
                onClick={() => openTask(task.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openTask(task.id);
                  }
                }}
                className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50"
              >
                <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{task.key}</span>
                <span className="flex-1 truncate text-sm font-medium text-ink">{task.title}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default EpicDetailPage;

import { useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { STORY_POINT_VALUES, TASK_PRIORITIES } from "@teampulse/shared";
import type { Board, BoardColumn, StoryPoints, Task, TaskPriority } from "@teampulse/shared";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import { columnBadgeClasses } from "../columnColors";
import MarkdownEditor from "./MarkdownEditor";
import MoveTaskControl from "./MoveTaskControl";
import NotesSection from "./NotesSection";

interface TaskDetailPanelProps {
  task: Task;
  columns: BoardColumn[];
  board: Board;
  workspaceKey: string;
  onBack: () => void;
}

const selectClasses =
  "rounded border border-slate-300 px-2 py-1 text-xs focus:border-primary focus:outline-none";

function TaskDetailPanel({ task, columns, board, workspaceKey, onBack }: TaskDetailPanelProps) {
  const updateTask = useUpdateTask();
  const usersQuery = useUsers();
  const currentColumn = columns.find((column) => column.id === task.columnId);
  const statusClasses = currentColumn
    ? columnBadgeClasses(currentColumn.position)
    : "border border-slate-300 bg-white text-slate-700";

  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");

  const startEditingDescription = () => {
    setDescriptionDraft(task.description ?? "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    const trimmed = descriptionDraft.trim();
    if (!trimmed) {
      return;
    }
    updateTask.mutate(
      { id: task.id, input: { description: trimmed } },
      { onSuccess: () => setIsEditingDescription(false) },
    );
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <button
        type="button"
        className="flex items-center gap-1 self-start text-sm text-slate-500 hover:text-slate-700"
        onClick={onBack}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to board
      </button>

      <div>
        <p className="text-xs font-semibold text-slate-400">{task.key}</p>
        <h2 className="text-lg font-semibold text-ink">{task.title}</h2>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {columns.length > 0 && (
          <select
            aria-label="Status"
            className={`rounded px-2 py-1 text-xs font-semibold focus:outline-none ${statusClasses}`}
            value={task.columnId}
            onChange={(event) =>
              updateTask.mutate({ id: task.id, input: { columnId: event.target.value } })
            }
          >
            {columns.map((column) => (
              <option key={column.id} value={column.id}>
                {column.label}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Priority"
          className={`rounded px-2 py-1 text-xs font-medium capitalize focus:outline-none ${PRIORITY_BADGE_CLASSES[task.priority]}`}
          value={task.priority}
          onChange={(event) =>
            updateTask.mutate({ id: task.id, input: { priority: event.target.value as TaskPriority } })
          }
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          className={selectClasses}
          value={task.assigneeId ?? ""}
          onChange={(event) =>
            updateTask.mutate({ id: task.id, input: { assigneeId: event.target.value || null } })
          }
        >
          <option value="">Unassigned</option>
          {usersQuery.data?.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
        <MoveTaskControl task={task} currentBoard={board} workspaceKey={workspaceKey} />
      </div>

      <div className="mt-4">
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
        ) : task.description ? (
          <div className="group flex items-start justify-between gap-2">
            <div className="prose prose-sm max-w-none text-sm text-slate-700">
              <ReactMarkdown>{task.description}</ReactMarkdown>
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

      <div className="mt-4">
        <label htmlFor="task-story-points" className="mb-1.5 block text-xs font-medium text-slate-600">
          Story points
        </label>
        <select
          id="task-story-points"
          className={selectClasses}
          value={task.storyPoints ?? ""}
          onChange={(event) =>
            updateTask.mutate({
              id: task.id,
              input: {
                storyPoints: event.target.value === "" ? null : (Number(event.target.value) as StoryPoints),
              },
            })
          }
        >
          <option value="">None</option>
          {STORY_POINT_VALUES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6 border-t border-slate-200 pt-4">
        <NotesSection taskId={task.id} />
      </div>
    </div>
  );
}

export default TaskDetailPanel;

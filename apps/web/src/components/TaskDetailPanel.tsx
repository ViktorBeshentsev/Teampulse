import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { STORY_POINT_VALUES, TASK_PRIORITIES } from "@teampulse/shared";
import type { Board, BoardColumn, StoryPoints, Task, TaskPriority } from "@teampulse/shared";
import { useCurrentUser } from "../hooks/useAuth";
import { useSubtasks, useTask, useUpdateTask } from "../hooks/useTasks";
import { useWorkspaceMembers } from "../hooks/useWorkspaceMembers";
import { useEpics } from "../hooks/useEpics";
import { canManage } from "../lib/roles";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import { columnBadgeClasses } from "../columnColors";
import CreateSubtaskModal from "./CreateSubtaskModal";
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
  "rounded border border-slate-300 bg-white px-2 py-1 text-xs text-ink focus:border-primary focus:outline-none";

function TaskDetailPanel({ task, columns, board, workspaceKey, onBack }: TaskDetailPanelProps) {
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const updateTask = useUpdateTask();
  const membersQuery = useWorkspaceMembers(task.workspaceId);
  const epicsQuery = useEpics(task.workspaceId);
  const parentQuery = useTask(task.parentTaskId);
  const subtasksQuery = useSubtasks(task.id);
  // Only a plain top-level task can carry an Epic link or its own subtasks —
  // an epic doesn't have either, and subtasks stay exactly one level deep
  // (a subtask's "epic" is implied by its parent's, not its own).
  const isTopLevelTask = !task.isEpic && !task.parentTaskId;
  const currentColumn = columns.find((column) => column.id === task.columnId);
  const statusClasses = currentColumn
    ? columnBadgeClasses(currentColumn.position)
    : "border border-slate-300 bg-white text-slate-700";

  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [isSubtaskModalOpen, setIsSubtaskModalOpen] = useState(false);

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
        {task.parentTaskId && parentQuery.data && (
          <button
            type="button"
            className="mb-1 text-xs text-slate-500 hover:text-primary hover:underline"
            onClick={() => navigate(`/task/${task.parentTaskId}`)}
          >
            Subtask of {parentQuery.data.key} {parentQuery.data.title}
          </button>
        )}
        <p className="text-xs font-semibold text-slate-400">{task.key}</p>
        <h2 className="text-lg font-semibold text-ink">{task.title}</h2>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {columns.length > 0 && board.type !== "backlog" && (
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
        {canManage(currentUser) && (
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
        )}
        {canManage(currentUser) && (
          <select
            aria-label="Assignee"
            className={selectClasses}
            value={task.assigneeId ?? ""}
            onChange={(event) =>
              updateTask.mutate({ id: task.id, input: { assigneeId: event.target.value || null } })
            }
          >
            <option value="">Unassigned</option>
            {membersQuery.data?.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        )}
        {isTopLevelTask && epicsQuery.data && epicsQuery.data.length > 0 && canManage(currentUser) && (
          <select
            aria-label="Epic"
            className={selectClasses}
            value={task.epicId ?? ""}
            onChange={(event) =>
              updateTask.mutate({ id: task.id, input: { epicId: event.target.value || null } })
            }
          >
            <option value="">No epic</option>
            {epicsQuery.data?.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epic.key} {epic.title}
              </option>
            ))}
          </select>
        )}
        {canManage(currentUser) && (
          <select
            id="task-story-points"
            aria-label="Story points"
            className={selectClasses}
            value={task.storyPoints ?? 0}
            onChange={(event) =>
              updateTask.mutate({
                id: task.id,
                input: { storyPoints: Number(event.target.value) as StoryPoints },
              })
            }
          >
            {STORY_POINT_VALUES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        )}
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
            {canManage(currentUser) && (
              <button
                type="button"
                aria-label="Edit description"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                onClick={startEditingDescription}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          canManage(currentUser) && (
            <button
              type="button"
              className="text-sm text-slate-400 hover:text-primary"
              onClick={startEditingDescription}
            >
              + Add description
            </button>
          )
        )}
      </div>

      {isTopLevelTask && (
        <div className="mt-6 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Subtasks</h3>
            <button
              type="button"
              className="text-sm text-primary hover:underline"
              onClick={() => setIsSubtaskModalOpen(true)}
            >
              + Add subtask
            </button>
          </div>
          {subtasksQuery.data?.length === 0 && (
            <p className="mt-2 text-sm text-slate-500">No subtasks yet.</p>
          )}
          {subtasksQuery.data && subtasksQuery.data.length > 0 && (
            <div className="mt-2 flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {subtasksQuery.data.map((subtask) => (
                <div
                  key={subtask.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/task/${subtask.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      navigate(`/task/${subtask.id}`);
                    }
                  }}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50"
                >
                  <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{subtask.key}</span>
                  <span className="flex-1 truncate text-sm font-medium text-ink">{subtask.title}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-6 border-t border-slate-200 pt-4">
        <NotesSection taskId={task.id} />
      </div>

      {isSubtaskModalOpen && (
        <CreateSubtaskModal
          parentTaskId={task.id}
          workspaceId={task.workspaceId}
          onClose={() => setIsSubtaskModalOpen(false)}
        />
      )}
    </div>
  );
}

export default TaskDetailPanel;

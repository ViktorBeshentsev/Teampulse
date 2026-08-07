import { useState } from "react";
import type { FormEvent } from "react";
import { DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { USER_CREATABLE_BOARD_TYPES } from "@teampulse/shared";
import type { Board, UserCreatableBoardType } from "@teampulse/shared";
import { useBoards, useCreateBoard, useDeleteBoard, useUpdateBoard } from "../hooks/useBoards";
import { LAST_BOARD_STORAGE_KEY, LAST_WORKSPACE_STORAGE_KEY } from "../routes/boardStorage";
import Modal from "./Modal";

interface BoardTabsProps {
  workspaceId: string;
  workspaceKey: string;
  activeBoardId: string;
}

// Pulled out as a pure function (same reasoning as KanbanBoard's
// resolveDropColumn/applyColumnOverrides) so reordering logic is testable
// without simulating a real pointer-based drag in jsdom.
export function reorderBoards(boards: Board[], activeId: string, overId: string): Board[] | null {
  if (activeId === overId) return null;
  const oldIndex = boards.findIndex((board) => board.id === activeId);
  const newIndex = boards.findIndex((board) => board.id === overId);
  if (oldIndex === -1 || newIndex === -1) return null;
  return arrayMove(boards, oldIndex, newIndex);
}

interface SortableBoardTabProps {
  board: Board;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

// A tab is draggable by its label; the delete button stays outside the drag
// listeners so a click on it never gets mistaken for a drag start.
function SortableBoardTab({ board, isActive, onSelect, onDelete }: SortableBoardTabProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: board.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-center ${isDragging ? "opacity-50" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onSelect}
        className={`cursor-grab touch-none rounded-t px-3 py-1.5 text-sm font-medium active:cursor-grabbing ${
          isActive ? "border-b-2 border-primary text-ink" : "text-slate-500 hover:text-ink"
        }`}
      >
        {board.name}
      </button>
      <button
        type="button"
        aria-label={`Delete board "${board.name}"`}
        onClick={onDelete}
        className="rounded p-1 text-slate-300 opacity-0 hover:bg-slate-100 hover:text-danger group-hover:opacity-100"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

function BoardTabs({ workspaceId, workspaceKey, activeBoardId }: BoardTabsProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const boardsQuery = useBoards(workspaceId);
  const createBoard = useCreateBoard(workspaceId);
  const updateBoard = useUpdateBoard();
  const deleteBoard = useDeleteBoard();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardType, setNewBoardType] = useState<UserCreatableBoardType>("kanban");
  // Sprint boards aren't part of this tab strip at all — they're reached
  // only via the sidebar's Sprints tree (WorkspaceNavTree/SprintTree), never
  // shown or reorderable here, and can't be deleted through this UI either.
  const visibleBoards = (boardsQuery.data ?? []).filter((board) => board.type !== "sprint");
  // A workspace only ever needs one Backlog view — once it has one, further
  // boards are always Kanban, with no type choice offered.
  const hasBacklogBoard = boardsQuery.data?.some((board) => board.type === "backlog") ?? false;

  const handleSelect = (board: Board) => {
    if (board.id === activeBoardId) return;
    localStorage.setItem(LAST_WORKSPACE_STORAGE_KEY, workspaceKey);
    localStorage.setItem(LAST_BOARD_STORAGE_KEY, board.name);
    navigate(`/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(board.name)}`);
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!newBoardName.trim()) {
      return;
    }
    createBoard.mutate(
      { name: newBoardName.trim(), type: hasBacklogBoard ? "kanban" : newBoardType },
      {
        onSuccess: (board) => {
          setNewBoardName("");
          setNewBoardType("kanban");
          setIsModalOpen(false);
          handleSelect(board);
        },
      },
    );
  };

  const handleDelete = (board: Board) => {
    if (!window.confirm(`Delete board "${board.name}"? This will permanently delete all its tasks.`)) {
      return;
    }
    const remaining = visibleBoards.filter((b) => b.id !== board.id);
    deleteBoard.mutate(board.id, {
      onSuccess: () => {
        if (board.id !== activeBoardId) return;
        const next = remaining[0];
        if (next) {
          handleSelect(next);
        } else {
          navigate("/");
        }
      },
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const reordered = reorderBoards(visibleBoards, String(active.id), String(over.id));
    if (!reordered) return;
    // Set the reordered list in the cache immediately so the tab bar doesn't
    // snap back to its old order while the position PATCH requests settle.
    // Sprint boards were already excluded from visibleBoards, so they simply
    // keep their existing position values — untouched by this reorder.
    const sprintBoards = (boardsQuery.data ?? []).filter((board) => board.type === "sprint");
    queryClient.setQueryData(["boards", workspaceId], [...reordered, ...sprintBoards]);
    reordered.forEach((board, index) => {
      if (board.position !== index) {
        updateBoard.mutate({ id: board.id, input: { position: index } });
      }
    });
  };

  return (
    <div className="flex items-center gap-1 border-b border-slate-200">
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <SortableContext
          items={visibleBoards.map((board) => board.id)}
          strategy={horizontalListSortingStrategy}
        >
          {visibleBoards.map((board) => (
            <SortableBoardTab
              key={board.id}
              board={board}
              isActive={board.id === activeBoardId}
              onSelect={() => handleSelect(board)}
              onDelete={() => handleDelete(board)}
            />
          ))}
        </SortableContext>
      </DndContext>
      <button
        type="button"
        aria-label="New board"
        onClick={() => setIsModalOpen(true)}
        className="ml-1 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>

      {isModalOpen && (
        <Modal onClose={() => setIsModalOpen(false)}>
          <form className="flex w-72 flex-col gap-3" onSubmit={handleCreate}>
            <h2 className="text-lg font-semibold text-ink">New board</h2>
            <label htmlFor="board-name" className="text-xs font-medium text-slate-600">
              Name
            </label>
            <input
              id="board-name"
              className="rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
              placeholder="Backlog"
              value={newBoardName}
              onChange={(event) => setNewBoardName(event.target.value)}
              autoFocus
              required
            />
            {!hasBacklogBoard && (
              <>
                <span className="text-xs font-medium text-slate-600">Type</span>
                <div role="group" aria-label="Board type" className="flex gap-1.5">
                  {USER_CREATABLE_BOARD_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={newBoardType === type}
                      onClick={() => setNewBoardType(type)}
                      className={`rounded-full border px-3 py-1 text-sm font-medium capitalize transition-colors ${
                        newBoardType === type
                          ? "border-primary bg-primary text-white"
                          : "border-slate-300 bg-white text-slate-500 hover:border-slate-400"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                className="rounded px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                disabled={createBoard.isPending}
              >
                {createBoard.isPending ? "Creating…" : "Create"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default BoardTabs;

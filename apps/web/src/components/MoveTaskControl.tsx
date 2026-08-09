import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Board, Task } from "@teampulse/shared";
import { useBoards } from "../hooks/useBoards";
import { useUpdateTask } from "../hooks/useTasks";
import { listBoardColumns } from "../api/board-columns";

interface MoveTaskControlProps {
  task: Task;
  currentBoard: Board;
  workspaceKey: string;
}

// Moving a task to a column on a different board already works through the
// existing PATCH /tasks/:id columnId update — it accepts any real column id
// regardless of which board it belongs to (see .claude/docs/api.md). Every
// target board here comes from useBoards(task.workspaceId), so it's always
// a same-workspace move, which is exactly the case that already works
// correctly (no backend change needed).
function MoveTaskControl({ task, currentBoard, workspaceKey }: MoveTaskControlProps) {
  const boardsQuery = useBoards(task.workspaceId);
  const updateTask = useUpdateTask();
  const navigate = useNavigate();
  const [isMoving, setIsMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetBoards = (boardsQuery.data ?? []).filter((board) => {
    if (board.id === currentBoard.id) {
      return false;
    }
    return currentBoard.type === "backlog"
      ? board.type === "sprint"
      : board.type === "backlog";
  });

  if (targetBoards.length === 0) {
    return null;
  }

  const isMovingToSprint = currentBoard.type === "backlog";
  const label = isMovingToSprint ? "Move to sprint" : "Move to Backlog";

  const handleMove = async (targetBoard: Board) => {
    setError(null);
    setIsMoving(true);
    try {
      const targetColumns = await listBoardColumns(targetBoard.id);
      const firstColumn = targetColumns[0];
      if (!firstColumn) {
        setError("That board has no columns yet.");
        setIsMoving(false);
        return;
      }
      updateTask.mutate(
        { id: task.id, input: { columnId: firstColumn.id } },
        {
          onSuccess: () => {
            setIsMoving(false);
            navigate(
              `/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(targetBoard.name)}/ticket/${encodeURIComponent(task.key)}`,
            );
          },
          onError: () => {
            setError("Failed to move the task.");
            setIsMoving(false);
          },
        },
      );
    } catch {
      setError("Failed to move the task.");
      setIsMoving(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label={label}
        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-ink focus:border-primary focus:outline-none disabled:opacity-60"
        value=""
        disabled={isMoving}
        onChange={(event) => {
          const target = targetBoards.find((board) => board.id === event.target.value);
          if (target) {
            void handleMove(target);
          }
        }}
      >
        <option value="" disabled>
          {isMoving ? "Moving…" : `${label}…`}
        </option>
        {targetBoards.map((board) => (
          <option key={board.id} value={board.id}>
            {board.name}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export default MoveTaskControl;

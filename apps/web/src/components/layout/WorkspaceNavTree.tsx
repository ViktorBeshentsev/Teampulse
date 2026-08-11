import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useCurrentUser } from "../../hooks/useAuth";
import { useBoards, useCreateBoard } from "../../hooks/useBoards";
import { canManage } from "../../lib/roles";
import SprintTree from "./SprintTree";

interface WorkspaceNavTreeProps {
  workspaceId: string;
  workspaceKey: string;
}

// Rendered under a workspace row in Sidebar.tsx when it's expanded — sibling
// entries: "Epics" and "Analytics" (plain navigation links), "Sprints" (its
// own expand/collapse, revealing SprintTree), and "Backlog" — always shown,
// even for a pre-existing workspace from before auto-provisioning shipped
// that doesn't have one yet: clicking it then creates the board first and
// navigates once it's ready, rather than the link simply not existing. Board
// creation is admin/moderator-only (see apps/api/src/routes/boards.ts), so a
// regular user clicking a not-yet-created Backlog just does nothing.
function WorkspaceNavTree({ workspaceId, workspaceKey }: WorkspaceNavTreeProps) {
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const [isSprintsExpanded, setIsSprintsExpanded] = useState(false);
  const boardsQuery = useBoards(workspaceId);
  const createBoard = useCreateBoard(workspaceId);
  const backlogBoard = boardsQuery.data?.find((board) => board.type === "backlog");

  const goToBoard = (boardName: string) =>
    navigate(`/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(boardName)}`);

  const handleBacklogClick = () => {
    if (backlogBoard) {
      goToBoard(backlogBoard.name);
      return;
    }
    if (!canManage(currentUser)) {
      return;
    }
    createBoard.mutate({ name: "Backlog", type: "backlog" }, { onSuccess: (board) => goToBoard(board.name) });
  };

  return (
    <div className="ml-5 flex flex-col gap-0.5 border-l border-white/10 pl-2">
      <button
        type="button"
        onClick={() => navigate(`/workspace/${encodeURIComponent(workspaceKey)}/epics`)}
        className="rounded px-2 py-1 text-left text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white"
      >
        Epics
      </button>
      <button
        type="button"
        onClick={() => navigate(`/workspace/${encodeURIComponent(workspaceKey)}/analytics`)}
        className="rounded px-2 py-1 text-left text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white"
      >
        Analytics
      </button>
      <button
        type="button"
        aria-expanded={isSprintsExpanded}
        onClick={() => setIsSprintsExpanded((prev) => !prev)}
        className="flex items-center gap-1 rounded px-2 py-1 text-left text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white"
      >
        {isSprintsExpanded ? (
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        Sprints
      </button>
      {isSprintsExpanded && <SprintTree workspaceId={workspaceId} workspaceKey={workspaceKey} />}
      <button
        type="button"
        onClick={handleBacklogClick}
        disabled={createBoard.isPending}
        className="rounded px-2 py-1 text-left text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white disabled:opacity-60"
      >
        Backlog
      </button>
    </div>
  );
}

export default WorkspaceNavTree;

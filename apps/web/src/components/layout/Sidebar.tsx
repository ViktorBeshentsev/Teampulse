import { useState } from "react";
import { KanbanSquare, Plus, Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { listBoards } from "../../api/boards";
import { useDeleteWorkspace, useWorkspaces } from "../../hooks/useWorkspaces";
import CreateWorkspaceModal from "../CreateWorkspaceModal";
import { LAST_BOARD_KEY, LAST_WORKSPACE_KEY } from "../../routes/boardStorage";

function Sidebar() {
  const { workspaceId: activeWorkspaceId } = useParams<{ workspaceId?: string }>();
  const navigate = useNavigate();
  const workspacesQuery = useWorkspaces();
  const deleteWorkspace = useDeleteWorkspace();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const goToWorkspace = async (workspaceId: string) => {
    if (workspaceId === activeWorkspaceId) return;
    const boards = await listBoards(workspaceId);
    const boardId = boards[0]?.id;
    if (!boardId) return;
    localStorage.setItem(LAST_WORKSPACE_KEY, workspaceId);
    localStorage.setItem(LAST_BOARD_KEY, boardId);
    navigate(`/w/${workspaceId}/b/${boardId}`);
  };

  const handleDelete = (workspace: { id: string; name: string }) => {
    if (
      !window.confirm(
        `Delete workspace "${workspace.name}"? This will permanently delete all its boards and tasks.`,
      )
    ) {
      return;
    }
    const remaining = (workspacesQuery.data ?? []).filter((w) => w.id !== workspace.id);
    deleteWorkspace.mutate(workspace.id, {
      onSuccess: async () => {
        if (workspace.id !== activeWorkspaceId) return;
        const next = remaining[0];
        if (next) {
          await goToWorkspace(next.id);
        } else {
          navigate("/");
        }
      },
    });
  };

  return (
    <aside className="flex w-56 shrink-0 flex-col bg-ink text-white">
      <div className="flex items-center gap-2 px-4 py-5">
        <span className="flex h-8 w-8 items-center justify-center rounded bg-primary font-bold text-white">
          T
        </span>
        <span className="text-lg font-semibold">TeamPulse</span>
      </div>

      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-white/50">Workspaces</span>
        <button
          type="button"
          aria-label="New workspace"
          onClick={() => setIsModalOpen(true)}
          className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex flex-col gap-1 px-2">
        {workspacesQuery.data?.map((workspace) => (
          <div key={workspace.id} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => goToWorkspace(workspace.id)}
              className={`flex flex-1 items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium ${
                workspace.id === activeWorkspaceId
                  ? "bg-white/10 text-white"
                  : "text-white/70 hover:bg-white/5 hover:text-white"
              }`}
            >
              <KanbanSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{workspace.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete workspace "${workspace.name}"`}
              onClick={() => handleDelete(workspace)}
              className="rounded p-1 text-white/30 opacity-0 hover:bg-white/10 hover:text-danger-light group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </nav>

      {isModalOpen && (
        <CreateWorkspaceModal
          onClose={() => setIsModalOpen(false)}
          onCreated={async (workspaceId) => {
            setIsModalOpen(false);
            await goToWorkspace(workspaceId);
          }}
        />
      )}
    </aside>
  );
}

export default Sidebar;

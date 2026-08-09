import { useState } from "react";
import { ChevronDown, ChevronRight, KanbanSquare, Plus, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type { Workspace } from "@teampulse/shared";
import { useCurrentUser } from "../../hooks/useAuth";
import { useDeleteWorkspace, useWorkspaces } from "../../hooks/useWorkspaces";
import { isAdmin } from "../../lib/roles";
import CreateWorkspaceModal from "../CreateWorkspaceModal";
import WorkspaceNavTree from "./WorkspaceNavTree";

function Sidebar() {
  const { workspaceKey: activeWorkspaceKey } = useParams<{ workspaceKey?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: currentUser } = useCurrentUser();
  const workspacesQuery = useWorkspaces();
  const deleteWorkspace = useDeleteWorkspace();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expandedWorkspaceIds, setExpandedWorkspaceIds] = useState<Set<string>>(() => new Set());

  const toggleExpanded = (workspaceId: string) => {
    setExpandedWorkspaceIds((prev) => {
      const next = new Set(prev);
      if (next.has(workspaceId)) {
        next.delete(workspaceId);
      } else {
        next.add(workspaceId);
      }
      return next;
    });
  };

  const goToWorkspace = (workspace: Workspace) => {
    // Compares the exact path, not just workspace.key === activeWorkspaceKey
    // — that param is set on *any* route under this workspace (e.g. a board
    // page), so a plain key comparison would silently no-op a click meant
    // to leave that board and land on the Overview page below.
    const overviewPath = `/workspace/${encodeURIComponent(workspace.key)}`;
    if (location.pathname === overviewPath) return;
    navigate(overviewPath);
  };

  const handleDelete = (workspace: Workspace) => {
    if (
      !window.confirm(
        `Delete workspace "${workspace.name}"? This will permanently delete all its boards and tasks.`,
      )
    ) {
      return;
    }
    const remaining = (workspacesQuery.data ?? []).filter((w) => w.id !== workspace.id);
    deleteWorkspace.mutate(workspace.id, {
      onSuccess: () => {
        if (workspace.key !== activeWorkspaceKey) return;
        const next = remaining[0];
        if (next) {
          goToWorkspace(next);
        } else {
          navigate("/");
        }
      },
    });
  };

  return (
    <aside className="flex w-56 shrink-0 flex-col bg-ink text-white">
      <button
        type="button"
        onClick={() => navigate("/")}
        className="flex items-center gap-2 px-4 py-5 text-left hover:opacity-90"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded bg-primary font-bold text-white"
        >
          T
        </span>
        <span className="text-lg font-semibold">TeamPulse</span>
      </button>

      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-white/50">Workspaces</span>
        {isAdmin(currentUser) && (
          <button
            type="button"
            aria-label="New workspace"
            onClick={() => setIsModalOpen(true)}
            className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav className="flex flex-col gap-1 px-2">
        {workspacesQuery.data?.map((workspace) => {
          const isExpanded = expandedWorkspaceIds.has(workspace.id);
          return (
            <div key={workspace.id} className="flex flex-col">
              <div className="group flex items-center gap-1">
                <button
                  type="button"
                  aria-label={isExpanded ? `Collapse workspace "${workspace.name}"` : `Expand workspace "${workspace.name}"`}
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpanded(workspace.id)}
                  className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => goToWorkspace(workspace)}
                  className={`flex flex-1 items-start gap-3 rounded-md px-3 py-2 text-left text-sm font-medium ${
                    workspace.key === activeWorkspaceKey
                      ? "bg-white/10 text-white"
                      : "text-white/70 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <KanbanSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{workspace.name}</span>
                </button>
                {isAdmin(currentUser) && (
                  <button
                    type="button"
                    aria-label={`Delete workspace "${workspace.name}"`}
                    onClick={() => handleDelete(workspace)}
                    className="rounded p-1 text-white/30 opacity-0 hover:bg-white/10 hover:text-danger-light group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              {isExpanded && (
                <div className="mt-0.5">
                  <WorkspaceNavTree workspaceId={workspace.id} workspaceKey={workspace.key} />
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {isModalOpen && (
        <CreateWorkspaceModal
          onClose={() => setIsModalOpen(false)}
          onCreated={(workspace) => {
            setIsModalOpen(false);
            goToWorkspace(workspace);
          }}
        />
      )}
    </aside>
  );
}

export default Sidebar;

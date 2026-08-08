import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useCurrentUser } from "../hooks/useAuth";
import { useResolvedWorkspace } from "../hooks/useResolvedWorkspace";
import { useEpics } from "../hooks/useEpics";
import { canManage } from "../lib/roles";
import CreateEpicModal from "../components/CreateEpicModal";

// A flat, "backlog board"-styled list of a workspace's Epics — reusing
// BacklogList's row visuals conceptually, but epics have no priority/story
// points/assignee pills to render, so this is its own small component rather
// than forcing BacklogList to become render-agnostic for a two-field row.
function EpicsPage() {
  const { workspaceKey } = useParams<{ workspaceKey: string }>();
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { workspace, isLoading, isError } = useResolvedWorkspace(workspaceKey);
  const epicsQuery = useEpics(workspace?.id);

  if (!workspaceKey) {
    return null;
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading epics…</p>;
  }

  if (isError || !workspace) {
    return <p className="text-sm text-danger">Workspace not found.</p>;
  }

  const openEpic = (epicKey: string) =>
    navigate(`/workspace/${encodeURIComponent(workspaceKey)}/epic/${encodeURIComponent(epicKey)}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-ink">Epics</h1>
        {canManage(currentUser) && (
          <button
            type="button"
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark"
            onClick={() => setIsModalOpen(true)}
          >
            + New epic
          </button>
        )}
      </div>

      {epicsQuery.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {epicsQuery.isError && <p className="text-sm text-danger">Failed to load epics.</p>}
      {epicsQuery.data?.length === 0 && <p className="text-sm text-slate-500">No epics yet.</p>}

      {epicsQuery.data && epicsQuery.data.length > 0 && (
        <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {epicsQuery.data.map((epic) => (
            <div
              key={epic.id}
              role="button"
              tabIndex={0}
              onClick={() => openEpic(epic.key)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openEpic(epic.key);
                }
              }}
              className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50"
            >
              <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{epic.key}</span>
              <span className="flex-1 truncate text-sm font-medium text-ink">{epic.title}</span>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && <CreateEpicModal workspaceId={workspace.id} onClose={() => setIsModalOpen(false)} />}
    </div>
  );
}

export default EpicsPage;

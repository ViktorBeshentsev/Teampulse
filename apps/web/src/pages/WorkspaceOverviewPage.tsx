import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useCurrentUser } from "../hooks/useAuth";
import { useResolvedWorkspace } from "../hooks/useResolvedWorkspace";
import { useEpics } from "../hooks/useEpics";
import { useBoards, useCreateBoard } from "../hooks/useBoards";
import { useGenerateNextSprintPeriod, useSprints } from "../hooks/useSprints";
import { useUpdateWorkspace } from "../hooks/useWorkspaces";
import { canManage } from "../lib/roles";
import { currentQuarterLabel, groupByQuarter } from "../lib/sprintGrouping";
import MarkdownEditor from "../components/MarkdownEditor";

// The workspace click target from the sidebar — a landing page showing the
// workspace's own description plus links into its Epics, Backlog, and
// Sprints (grouped by quarter), instead of jumping straight to an arbitrary
// board. Sprints reuse the same groupByQuarter/currentQuarterLabel helpers
// as the sidebar's SprintTree so the two never drift apart.
function WorkspaceOverviewPage() {
  const { workspaceKey } = useParams<{ workspaceKey: string }>();
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const { workspace, isLoading, isError } = useResolvedWorkspace(workspaceKey);
  const epicsQuery = useEpics(workspace?.id);
  const boardsQuery = useBoards(workspace?.id);
  const sprintsQuery = useSprints(workspace?.id);
  const createBoard = useCreateBoard(workspace?.id);
  const updateWorkspace = useUpdateWorkspace();
  const generateNextSprintPeriod = useGenerateNextSprintPeriod(workspace?.id);

  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");

  if (!workspaceKey) {
    return null;
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading workspace…</p>;
  }

  if (isError || !workspace) {
    return <p className="text-sm text-danger">Workspace not found.</p>;
  }

  const startEditingDescription = () => {
    setDescriptionDraft(workspace.description ?? "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    const trimmed = descriptionDraft.trim();
    updateWorkspace.mutate(
      { id: workspace.id, input: { description: trimmed || null } },
      { onSuccess: () => setIsEditingDescription(false) },
    );
  };

  const backlogBoard = boardsQuery.data?.find((board) => board.type === "backlog");
  const goToEpics = () => navigate(`/workspace/${encodeURIComponent(workspaceKey)}/epics`);
  const goToBoard = (boardName: string) =>
    navigate(`/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(boardName)}`);

  const quarterGroups = groupByQuarter(sprintsQuery.data ?? []);
  const quarterLabels = [...quarterGroups.keys()].sort().reverse();
  const thisQuarter = currentQuarterLabel();

  // "+ Add year" only makes sense once the furthest-generated quarter is
  // already a Q4 — matches the server-side guard in generateNextYear
  // (apps/api/src/services/sprint-service.ts), computed here from the same
  // list already driving the quarter cards, no extra request.
  const sprints = sprintsQuery.data ?? [];
  const latestSprint = sprints.length > 0 ? sprints.reduce((a, b) => (b.sprintIndex > a.sprintIndex ? b : a)) : undefined;
  const canAddYear = latestSprint?.quarterLabel.endsWith("Q4") ?? false;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{workspace.key}</p>
        <h1 className="text-xl font-semibold text-ink">{workspace.name}</h1>
      </div>

      <div>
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
                disabled={updateWorkspace.isPending}
              >
                {updateWorkspace.isPending ? "Saving…" : "Save"}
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
        ) : workspace.description ? (
          <div className="group flex items-start justify-between gap-2">
            <div className="prose prose-sm max-w-none text-sm text-slate-700">
              <ReactMarkdown>{workspace.description}</ReactMarkdown>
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

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={goToEpics}
          className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-primary"
        >
          <span className="text-sm font-semibold text-ink">Epics</span>
          <span className="text-xs text-slate-500">
            {epicsQuery.data ? `${epicsQuery.data.length} epic${epicsQuery.data.length === 1 ? "" : "s"}` : "…"}
          </span>
        </button>

        {backlogBoard ? (
          <button
            type="button"
            onClick={() => goToBoard(backlogBoard.name)}
            className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-primary"
          >
            <span className="text-sm font-semibold text-ink">Backlog</span>
            <span className="text-xs text-slate-500">View the flat issue list</span>
          </button>
        ) : (
          canManage(currentUser) && (
            <button
              type="button"
              onClick={() => createBoard.mutate({ name: "Backlog", type: "backlog" })}
              disabled={createBoard.isPending}
              className="flex flex-col gap-1 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-left text-slate-500 hover:border-primary disabled:opacity-60"
            >
              <span className="text-sm font-semibold">
                {createBoard.isPending ? "Creating…" : "+ Create backlog board"}
              </span>
            </button>
          )
        )}
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Sprints</h2>
          {canManage(currentUser) && (
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                onClick={() => generateNextSprintPeriod.mutate({ unit: "quarter" })}
                disabled={generateNextSprintPeriod.isPending}
              >
                + Add quarter
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                onClick={() => generateNextSprintPeriod.mutate({ unit: "year" })}
                disabled={generateNextSprintPeriod.isPending || !canAddYear}
                title={canAddYear ? undefined : "Finish generating this year's quarters (through Q4) first"}
              >
                + Add year
              </button>
            </div>
          )}
        </div>

        {sprintsQuery.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
        {sprintsQuery.isError && <p className="text-sm text-danger">Failed to load sprints.</p>}

        <div className="flex flex-col gap-3">
          {quarterLabels.map((quarterLabel) => {
            const sprints = [...(quarterGroups.get(quarterLabel) ?? [])].sort(
              (a, b) => b.sprintIndex - a.sprintIndex,
            );
            return (
              <div key={quarterLabel} className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="mb-2 text-xs font-semibold text-slate-500">
                  {quarterLabel}
                  {quarterLabel === thisQuarter && (
                    <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">Current</span>
                  )}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {sprints.map((sprint) => (
                    <button
                      key={sprint.id}
                      type="button"
                      onClick={() => goToBoard(sprint.code)}
                      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs hover:border-primary ${
                        sprint.status === "completed"
                          ? "border-slate-200 text-slate-400"
                          : "border-slate-300 text-slate-700"
                      }`}
                    >
                      {sprint.status === "active" && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                          aria-label="Active sprint"
                        />
                      )}
                      {sprint.code}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default WorkspaceOverviewPage;

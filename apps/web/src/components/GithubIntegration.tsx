import type { Task } from "@teampulse/shared";
import { useCurrentUser } from "../hooks/useAuth";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import { canManage } from "../lib/roles";

const PR_STATUS_CLASSES: Record<string, string> = {
  open: "bg-primary text-white",
  merged: "bg-accent text-white",
  closed: "bg-slate-500 text-white",
};

function GithubIntegration({ task }: { task: Task }) {
  const { data: currentUser } = useCurrentUser();
  const createIssue = useCreateGithubIssue();
  const prStatusQuery = usePrStatus(task.id, Boolean(task.githubIssueNumber));

  if (!task.githubIssueNumber) {
    if (!canManage(currentUser)) {
      return null;
    }
    return (
      <button
        type="button"
        className="rounded bg-slate-800 px-2 py-1 text-xs font-medium text-white disabled:opacity-60"
        onClick={() => createIssue.mutate(task.id)}
        disabled={createIssue.isPending}
      >
        {createIssue.isPending ? "Creating issue…" : "Create issue"}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs">
      <a
        className="text-primary-dark hover:underline"
        href={task.githubIssueUrl}
        target="_blank"
        rel="noreferrer"
      >
        #{task.githubIssueNumber}
      </a>
      {prStatusQuery.data && (
        <a
          className={`rounded-full px-2 py-0.5 ${PR_STATUS_CLASSES[prStatusQuery.data.state] ?? "bg-slate-500 text-white"}`}
          href={prStatusQuery.data.url}
          target="_blank"
          rel="noreferrer"
        >
          PR {prStatusQuery.data.state}
        </a>
      )}
    </div>
  );
}

export default GithubIntegration;

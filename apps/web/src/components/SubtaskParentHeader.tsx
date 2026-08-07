import { useTask } from "../hooks/useTasks";

interface SubtaskParentHeaderProps {
  parentTaskId?: string;
}

// A small muted header showing "PARENT-KEY parent title" above a subtask's
// own card/row — shared by TaskCard (Kanban) and BacklogList so a subtask
// always visually links back to its parent, regardless of where it renders.
// useTask is cache-shared/deduped by TanStack Query, so this stays cheap
// even with many subtasks on screen at once.
function SubtaskParentHeader({ parentTaskId }: SubtaskParentHeaderProps) {
  const parentQuery = useTask(parentTaskId);
  if (!parentTaskId || !parentQuery.data) {
    return null;
  }
  return (
    <p className="truncate px-1 text-xs text-slate-400">
      {parentQuery.data.key} {parentQuery.data.title}
    </p>
  );
}

export default SubtaskParentHeader;

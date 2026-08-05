import { KanbanSquare } from "lucide-react";

function Sidebar() {
  return (
    <aside className="flex w-56 shrink-0 flex-col bg-ink text-white">
      <div className="flex items-center gap-2 px-4 py-5">
        <span className="flex h-8 w-8 items-center justify-center rounded bg-primary font-bold text-white">
          T
        </span>
        <span className="text-lg font-semibold">TeamPulse</span>
      </div>
      <nav className="flex flex-col gap-1 px-2">
        <a
          href="#"
          className="flex items-center gap-3 rounded-md bg-white/10 px-3 py-2 text-sm font-medium text-white"
        >
          <KanbanSquare className="h-4 w-4" aria-hidden="true" />
          Board
        </a>
      </nav>
    </aside>
  );
}

export default Sidebar;

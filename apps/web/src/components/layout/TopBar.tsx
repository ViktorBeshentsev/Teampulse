import type { ReactNode } from "react";
import { CircleUserRound } from "lucide-react";

interface TopBarProps {
  title: string;
  /**
   * Slot for page-specific right-side chrome. Defaults to a placeholder
   * user icon since there's no authenticated user yet — a later agent
   * wiring up auth should pass the real current-user display + logout
   * button here instead.
   */
  rightSlot?: ReactNode;
}

function TopBar({ title, rightSlot }: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
      <h1 className="text-base font-semibold text-ink">{title}</h1>
      <div className="flex items-center gap-3">
        {rightSlot ?? (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400"
            aria-label="Current user"
          >
            <CircleUserRound className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
    </header>
  );
}

export default TopBar;

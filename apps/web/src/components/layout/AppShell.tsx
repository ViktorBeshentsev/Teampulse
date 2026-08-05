import type { ReactNode } from "react";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";

interface AppShellProps {
  children: ReactNode;
  /** Page title shown in the TopBar. Defaults to "Board", the only page today. */
  title?: string;
  /** Forwarded to TopBar — see TopBar's rightSlot doc for auth-wiring intent. */
  rightSlot?: ReactNode;
}

function AppShell({ children, title = "Board", rightSlot }: AppShellProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar title={title} rightSlot={rightSlot} />
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

export default AppShell;

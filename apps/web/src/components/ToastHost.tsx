import { useEffect, useState } from "react";
import type { Toast } from "../lib/toast";
import { subscribeToToasts } from "../lib/toast";

// Mounted once in main.tsx, alongside <App/> — the only point in this app
// that wraps literally everything, including /login and /register, which
// per-route AppShell wrapping in App.tsx does not cover.
function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => subscribeToToasts(setToasts), []);

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} className="rounded bg-primary px-4 py-2 text-sm font-medium text-white shadow-lg">
          {toast.message}
        </div>
      ))}
    </div>
  );
}

export default ToastHost;

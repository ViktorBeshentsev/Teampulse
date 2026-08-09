export interface Toast {
  id: string;
  message: string;
}

const DISPLAY_MS = 3000;

let toasts: Toast[] = [];
let listeners: Array<(toasts: Toast[]) => void> = [];

function notify() {
  for (const listener of listeners) {
    listener(toasts);
  }
}

export function showToast(message: string): void {
  const toast: Toast = { id: crypto.randomUUID(), message };
  toasts = [...toasts, toast];
  notify();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== toast.id);
    notify();
  }, DISPLAY_MS);
}

export function subscribeToToasts(listener: (toasts: Toast[]) => void): () => void {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

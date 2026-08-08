import type { Notification } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listNotifications(): Promise<Notification[]> {
  return fetch("/notifications").then((res) => parseResponse<Notification[]>(res));
}

export function markNotificationRead(id: string): Promise<void> {
  return fetch(`/notifications/${id}/read`, { method: "PATCH" }).then((res) => parseResponse<void>(res));
}

export function markAllNotificationsRead(): Promise<void> {
  return fetch("/notifications/read-all", { method: "POST" }).then((res) => parseResponse<void>(res));
}

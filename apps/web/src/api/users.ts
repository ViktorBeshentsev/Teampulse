import type { User } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
}

export function listUsers(): Promise<User[]> {
  return fetch("/users").then((res) => parseResponse<User[]>(res));
}

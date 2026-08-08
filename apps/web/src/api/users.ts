import type { UpdateUserRoleInput, User } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
}

export function listUsers(): Promise<User[]> {
  return fetch("/users").then((res) => parseResponse<User[]>(res));
}

export function updateUserRole(id: string, input: UpdateUserRoleInput): Promise<User> {
  return fetch(`/users/${id}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<User>(res));
}

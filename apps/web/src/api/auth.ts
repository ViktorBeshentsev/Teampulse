import type { LoginInput, RegisterInput, UpdateProfileInput, User } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function register(input: RegisterInput): Promise<User> {
  return fetch("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  }).then((res) => parseResponse<User>(res));
}

export function login(input: LoginInput): Promise<User> {
  return fetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  }).then((res) => parseResponse<User>(res));
}

export function logout(): Promise<void> {
  return fetch("/auth/logout", {
    method: "POST",
    credentials: "include",
  }).then((res) => parseResponse<void>(res));
}

export function getCurrentUser(): Promise<User | null> {
  return fetch("/auth/me", { credentials: "include" }).then((res) => {
    if (res.status === 401) {
      return null;
    }
    return parseResponse<User>(res);
  });
}

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  return fetch("/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  }).then((res) => parseResponse<User>(res));
}

import type { User } from "@teampulse/shared";

// Shared role-gating predicates for conditionally rendering admin/moderator-
// only controls (workspace/board/epic/sprint management, ticket field edits
// beyond a column move) across the app — see the permission matrix in
// apps/api's route files for the server-side enforcement these mirror.
export function isAdmin(user?: User | null): boolean {
  return user?.role === "admin";
}

export function canManage(user?: User | null): boolean {
  return user?.role === "admin" || user?.role === "moderator";
}

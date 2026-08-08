// Shared by TaskCard/BacklogList (assignee-initials avatar) and
// TopBarUserMenu/ProfilePage (current-user avatar fallback), so it never
// drifts between the several places a name gets reduced to an avatar badge.
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

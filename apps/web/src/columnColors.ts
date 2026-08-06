// A fixed palette cycled by a column's position, since columns are now
// user-defined per board (added/removed/renamed) rather than a fixed global
// enum — a label like "todo"/"done" can no longer be looked up directly.
// The first four entries match the old STATUS_BADGE_CLASSES exactly, so a
// board with the default Todo/In Progress/Review/Done columns looks
// unchanged.
export const COLUMN_BADGE_PALETTE: string[] = [
  "bg-slate-100 text-slate-600 border border-slate-300",
  "bg-primary-light/40 text-primary-dark border border-primary-light",
  "bg-accent/15 text-accent border border-accent/40",
  "bg-primary-dark/10 text-primary-dark border border-primary-dark/30",
];

export function columnBadgeClasses(position: number): string {
  return COLUMN_BADGE_PALETTE[position % COLUMN_BADGE_PALETTE.length];
}

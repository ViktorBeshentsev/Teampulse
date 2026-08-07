// Sprint date math — pure functions, no I/O. Epoch is the first Monday on
// or after 2026-01-01 (2026-01-01 is a Thursday), i.e. the literal first
// Monday of the "sprints start from January 1, 2026" timeline. Every sprint
// is a fixed 14-day (Monday-to-Sunday) window computed purely from its
// index; consecutive sprints never overlap and never leave a gap.
export const SPRINT_EPOCH_MS = Date.UTC(2026, 0, 5);
const SPRINT_LENGTH_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SprintWindow {
  sprintIndex: number;
  startDate: string;
  endDate: string;
  quarterLabel: string;
}

function toDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function quarterLabelForMs(ms: number): string {
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  const quarter = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${year}Q${quarter}`;
}

// Sprint N (0-based): [epoch + 14N days, epoch + 14N + 13 days]. quarterLabel
// is derived purely from the start date's calendar quarter — sprintNumberInQuarter
// (used to build the "2026Q1S1"-style code) is NOT computed here, since it
// depends on the sequence of prior sprints, not just this one's date; the
// ensure-service (sprint-service.ts) tracks that as running state while it
// walks sprint indices in strictly increasing order.
export function computeSprintWindow(sprintIndex: number): SprintWindow {
  const startMs = SPRINT_EPOCH_MS + sprintIndex * SPRINT_LENGTH_DAYS * DAY_MS;
  const endMs = startMs + (SPRINT_LENGTH_DAYS - 1) * DAY_MS;
  return {
    sprintIndex,
    startDate: toDateString(startMs),
    endDate: toDateString(endMs),
    quarterLabel: quarterLabelForMs(startMs),
  };
}

// The highest sprint index whose start date falls on or before the end of
// the calendar quarter AFTER the one containing referenceDate — always keep
// the current quarter and the entirety of the next quarter fully generated,
// quarter-aligned (a quarter's sprints are always either all present or not
// yet started, never partially generated). Can be negative if referenceDate
// is before the epoch — callers treat that as "nothing to generate yet".
export function computeTargetSprintIndex(referenceDate: Date): number {
  const year = referenceDate.getUTCFullYear();
  const quarter = Math.floor(referenceDate.getUTCMonth() / 3) + 1;
  const endOfNextQuarterMs = Date.UTC(year, (quarter + 1) * 3, 0);
  return Math.floor((endOfNextQuarterMs - SPRINT_EPOCH_MS) / (SPRINT_LENGTH_DAYS * DAY_MS));
}

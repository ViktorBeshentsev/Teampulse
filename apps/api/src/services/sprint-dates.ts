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

// Same quarter-label derivation as computeSprintWindow's, exposed for
// callers (sprint-service.ts) that need a plain calendar date's quarter,
// not a sprint's.
export function quarterLabelOf(date: Date): string {
  return quarterLabelForMs(date.getTime());
}

function parseQuarterLabel(quarterLabel: string): { year: number; quarter: number } {
  const match = /^(\d+)Q([1-4])$/.exec(quarterLabel);
  if (!match) {
    throw new Error(`Invalid quarter label: ${quarterLabel}`);
  }
  return { year: Number(match[1]), quarter: Number(match[2]) };
}

// Quarter arithmetic on the "{year}Q{quarter}" label itself — n can be
// negative to go backward. Handles year rollover in both directions.
export function addQuarters(quarterLabel: string, n: number): string {
  const { year, quarter } = parseQuarterLabel(quarterLabel);
  const zeroBasedTotal = year * 4 + (quarter - 1) + n;
  const newYear = Math.floor(zeroBasedTotal / 4);
  const newQuarter = ((zeroBasedTotal % 4) + 4) % 4 + 1;
  return `${newYear}Q${newQuarter}`;
}

// The highest sprint index whose start date falls within quarterLabel —
// generalizes the "index at end-of-quarter" arithmetic to an arbitrary
// quarter instead of always "the quarter after referenceDate's".
export function lastSprintIndexOfQuarter(quarterLabel: string): number {
  const { year, quarter } = parseQuarterLabel(quarterLabel);
  const endOfQuarterMs = Date.UTC(year, quarter * 3, 0);
  return Math.floor((endOfQuarterMs - SPRINT_EPOCH_MS) / (SPRINT_LENGTH_DAYS * DAY_MS));
}

// The lowest sprint index whose start date falls within quarterLabel.
// "2026Q1" (the epoch's own quarter) is the base case — every earlier
// quarter has no sprints at all, so there's no "previous quarter's last
// index" to add one to.
export function firstSprintIndexOfQuarter(quarterLabel: string): number {
  if (quarterLabel === "2026Q1") {
    return 0;
  }
  return lastSprintIndexOfQuarter(addQuarters(quarterLabel, -1)) + 1;
}

// Sprint N (0-based): [epoch + 14N days, epoch + 14N + 13 days]. quarterLabel
// is derived purely from the start date's calendar quarter.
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
// the calendar quarter containing referenceDate — always keep the current
// quarter fully generated, quarter-aligned (a quarter's sprints are always
// either all present or not yet started, never partially generated). Further
// quarters only ever come from the explicit "+ Add quarter"/"+ Add year"
// actions (generateNextQuarter/generateNextYear below), never automatically.
// Can be negative if referenceDate is before the epoch — callers treat that
// as "nothing to generate yet".
export function computeTargetSprintIndex(referenceDate: Date): number {
  return lastSprintIndexOfQuarter(quarterLabelOf(referenceDate));
}

// The index of the sprint whose window actually contains referenceDate — the
// inverse of computeSprintWindow. Used as the starting point for a
// brand-new workspace's first-ever generation, so it never gets an
// already-elapsed sprint just because it happens to share a quarter with one.
export function currentSprintIndex(referenceDate: Date): number {
  return Math.floor((referenceDate.getTime() - SPRINT_EPOCH_MS) / (SPRINT_LENGTH_DAYS * DAY_MS));
}

// A sprint's 1-based position within its own quarter, computed directly from
// its index — no need to walk sequentially from the quarter's start. Lets
// the generation loop (sprint-service.ts) fill an arbitrary [start, end]
// index range without tracking any running "previous quarter" state.
export function sprintNumberInQuarter(sprintIndex: number): number {
  const { quarterLabel } = computeSprintWindow(sprintIndex);
  return sprintIndex - firstSprintIndexOfQuarter(quarterLabel) + 1;
}

// The quarter label of Q1 of the year after quarterLabel's own year — used
// by "+ Add year" to jump straight to next year's first quarter, skipping
// whatever remains of the in-between year.
export function firstQuarterOfNextYear(quarterLabel: string): string {
  const { year } = parseQuarterLabel(quarterLabel);
  return `${year + 1}Q1`;
}

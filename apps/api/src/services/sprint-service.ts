import type { Sprint } from "@teampulse/shared";
import { DuplicateSprintIndexError } from "../repositories/sprint-repository.js";
import type { SprintRepository } from "../repositories/sprint-repository.js";
import { createBoardWithDefaultColumns } from "./board-provisioning.js";
import type { BoardProvisioningDeps } from "./board-provisioning.js";
import {
  addQuarters,
  computeSprintWindow,
  computeTargetSprintIndex,
  currentSprintIndex,
  firstQuarterOfNextYear,
  lastSprintIndexOfQuarter,
  quarterLabelOf,
  sprintNumberInQuarter,
} from "./sprint-dates.js";

export interface SprintServiceDeps extends BoardProvisioningDeps {
  sprintRepository: SprintRepository;
}

const UNIQUE_VIOLATION = "23505";

function isDuplicateSprintIndex(error: unknown): boolean {
  if (error instanceof DuplicateSprintIndexError) {
    return true;
  }
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && error.code === UNIQUE_VIOLATION) {
    return true;
  }
  // drizzle-orm wraps the underlying pg error in a DrizzleQueryError,
  // exposing the original as `.cause` rather than re-throwing it directly
  // (same shape PostgresWorkspaceRepository's isUniqueViolation handles).
  return "cause" in error && isDuplicateSprintIndex(error.cause);
}

// Fills every sprint in [startIndex, targetIndex] (inclusive) that doesn't
// already exist for this workspace — a real Board + its default columns,
// then a paired sprints row. A pure range-fill: each index's quarterLabel/
// sprintNumberInQuarter is computed directly from itself (sprint-dates.ts),
// so callers can pass any start/target pair — including one that leaves a
// gap before it — without this function needing to know anything about
// what was generated before.
//
// Board+columns and the sprints row are NOT wrapped in one shared DB
// transaction — this repo has no cross-repository transaction plumbing
// anywhere (board+column creation elsewhere in this codebase isn't
// transactional either). The (workspace_id, sprint_index) unique constraint
// is the real concurrency guard: a losing concurrent call's sprints-row
// insert 23505s and is treated as "someone else already created this one" —
// it then deletes the board it just speculatively created for that same
// index (a compensating action, not a true rollback — a crash between the
// board insert and this cleanup could still rarely leave an orphan, an
// accepted gap given how infrequently this workspace-scoped backfill
// actually runs concurrently).
async function generateSprintsInIndexRange(
  deps: SprintServiceDeps,
  workspaceId: string,
  startIndex: number,
  targetIndex: number,
): Promise<void> {
  for (let index = startIndex; index <= targetIndex; index++) {
    const window = computeSprintWindow(index);
    const code = `${window.quarterLabel}S${sprintNumberInQuarter(index)}`;

    const board = await createBoardWithDefaultColumns(deps, workspaceId, {
      name: code,
      type: "sprint",
    });
    try {
      await deps.sprintRepository.create({
        workspaceId,
        boardId: board.id,
        sprintIndex: window.sprintIndex,
        quarterLabel: window.quarterLabel,
        sprintNumberInQuarter: sprintNumberInQuarter(index),
        code,
        startDate: window.startDate,
        endDate: window.endDate,
      });
    } catch (error) {
      if (!isDuplicateSprintIndex(error)) {
        throw error;
      }
      // Someone else already created this index — remove the board we
      // speculatively created for it rather than leaving it orphaned.
      await deps.boardRepository.remove(board.id);
    }
  }
}

// Ensures every sprint through computeTargetSprintIndex(referenceDate)
// exists for this workspace — called at the top of GET /workspaces/:id/sprints
// before listing, and at workspace-creation time. When the workspace has no
// sprints yet, generation starts at the sprint containing referenceDate
// itself (currentSprintIndex), never an earlier, already-elapsed one from
// the same quarter — a brand-new workspace has no use for sprints that, by
// the time it exists, can no longer be current. Also flips any
// elapsed-but-still-"planned" sprint to "completed".
export async function ensureSprintsUpToDate(
  deps: SprintServiceDeps,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  const latest = await deps.sprintRepository.getLatest(workspaceId);
  const startIndex = latest ? latest.sprintIndex + 1 : currentSprintIndex(referenceDate);
  const targetIndex = computeTargetSprintIndex(referenceDate);
  await generateSprintsInIndexRange(deps, workspaceId, startIndex, targetIndex);
  await autoCompleteElapsedSprints(deps.sprintRepository, workspaceId, referenceDate);
}

// The "+ Add quarter" action — extends generation exactly one quarter beyond
// whatever is currently the furthest-generated quarter, going further out
// than the current-quarter-only invariant ensureSprintsUpToDate maintains
// on its own. Runs the normal baseline first, so `latest` is guaranteed to
// exist afterward (computeTargetSprintIndex always covers at least the
// current sprint).
export async function generateNextQuarter(
  deps: SprintServiceDeps,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  await ensureSprintsUpToDate(deps, workspaceId, referenceDate);
  const latest = await deps.sprintRepository.getLatest(workspaceId);
  if (!latest) {
    return;
  }
  const targetIndex = lastSprintIndexOfQuarter(addQuarters(latest.quarterLabel, 1));
  await generateSprintsInIndexRange(deps, workspaceId, latest.sprintIndex + 1, targetIndex);
  await autoCompleteElapsedSprints(deps.sprintRepository, workspaceId, referenceDate);
}

// The "+ Add year" action — only usable once the furthest-generated quarter
// is already a year's Q4 (see PreviousYearIncompleteError below); jumps to
// Q1 of the following year. That precondition means this is always
// contiguous with what's already generated (Q4 -> next year's Q1 is the
// very next quarter in sequence) — never a gap.
export async function generateNextYear(
  deps: SprintServiceDeps,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  await ensureSprintsUpToDate(deps, workspaceId, referenceDate);
  const latest = await deps.sprintRepository.getLatest(workspaceId);
  if (!latest) {
    return;
  }
  if (!latest.quarterLabel.endsWith("Q4")) {
    throw new PreviousYearIncompleteError(latest.quarterLabel);
  }
  const targetQuarter = firstQuarterOfNextYear(latest.quarterLabel);
  const targetIndex = lastSprintIndexOfQuarter(targetQuarter);
  await generateSprintsInIndexRange(deps, workspaceId, latest.sprintIndex + 1, targetIndex);
  await autoCompleteElapsedSprints(deps.sprintRepository, workspaceId, referenceDate);
}

// Thrown by generateNextYear when the workspace's furthest-generated
// quarter isn't a year's Q4 yet — starting a new year only makes sense once
// the current one is actually finished. Callers (routes/sprints.ts) turn
// this into a 409.
export class PreviousYearIncompleteError extends Error {
  constructor(latestQuarterLabel: string) {
    super(`Cannot add a new year — ${latestQuarterLabel} is not a Q4 yet`);
  }
}

// Workspace creation's seed — only the current quarter, from today's own
// sprint through the end of its quarter. This is now the same baseline
// ensureSprintsUpToDate itself maintains on every read, so opening the new
// workspace's Sprints tree/Overview page afterward generates nothing further
// on its own — a later quarter only ever appears via the explicit
// "+ Add quarter"/"+ Add year" actions above.
export async function seedCurrentQuarterSprints(
  deps: SprintServiceDeps,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  const startIndex = currentSprintIndex(referenceDate);
  const targetIndex = lastSprintIndexOfQuarter(quarterLabelOf(referenceDate));
  await generateSprintsInIndexRange(deps, workspaceId, startIndex, targetIndex);
}

async function autoCompleteElapsedSprints(
  sprintRepository: SprintRepository,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  const referenceDateString = referenceDate.toISOString().slice(0, 10);
  const sprints = await sprintRepository.listByWorkspace(workspaceId);
  const elapsedStillPlanned = sprints.filter(
    (sprint: Sprint) => sprint.status === "planned" && sprint.endDate < referenceDateString,
  );
  for (const sprint of elapsedStillPlanned) {
    await sprintRepository.updateStatus(sprint.id, "completed");
  }
}

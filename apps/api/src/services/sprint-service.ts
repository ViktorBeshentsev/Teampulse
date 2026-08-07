import type { Sprint } from "@teampulse/shared";
import { DuplicateSprintIndexError } from "../repositories/sprint-repository.js";
import type { SprintRepository } from "../repositories/sprint-repository.js";
import { createBoardWithDefaultColumns } from "./board-provisioning.js";
import type { BoardProvisioningDeps } from "./board-provisioning.js";
import { computeSprintWindow, computeTargetSprintIndex } from "./sprint-dates.js";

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

// Ensures every sprint through computeTargetSprintIndex(referenceDate)
// exists for this workspace — called at the top of GET /workspaces/:id/sprints
// before listing. Generates any missing ones (a real Board + its default
// columns, then a paired sprints row) in strictly increasing index order,
// tracking quarterLabel/sprintNumberInQuarter as running state across the
// loop (resetting the in-quarter counter whenever the quarter changes) since
// that's the one thing computeSprintWindow can't derive from a single index
// alone. Also flips any elapsed-but-still-"planned" sprint to "completed".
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
export async function ensureSprintsUpToDate(
  deps: SprintServiceDeps,
  workspaceId: string,
  referenceDate: Date,
): Promise<void> {
  const latest = await deps.sprintRepository.getLatest(workspaceId);
  const targetIndex = computeTargetSprintIndex(referenceDate);

  let previousQuarterLabel = latest?.quarterLabel;
  let numberInQuarter = latest?.sprintNumberInQuarter ?? 0;
  let nextIndex = latest ? latest.sprintIndex + 1 : 0;

  for (; nextIndex <= targetIndex; nextIndex++) {
    const window = computeSprintWindow(nextIndex);
    numberInQuarter = window.quarterLabel === previousQuarterLabel ? numberInQuarter + 1 : 1;
    previousQuarterLabel = window.quarterLabel;
    const code = `${window.quarterLabel}S${numberInQuarter}`;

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
        sprintNumberInQuarter: numberInQuarter,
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

  await autoCompleteElapsedSprints(deps.sprintRepository, workspaceId, referenceDate);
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

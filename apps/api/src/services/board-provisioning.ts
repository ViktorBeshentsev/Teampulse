import type { BoardType } from "@teampulse/shared";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository, CreateBoardRepositoryInput } from "../repositories/board-repository.js";

// Every board needs at least one column so tasks.column_id stays satisfiable
// the moment it's created — a Kanban (or sprint, which is a Kanban board
// under the hood) board gets the same 4 default statuses as the auto-created
// "Main" board, a Backlog board gets a single implicit column that never
// surfaces in the UI.
const DEFAULT_KANBAN_COLUMN_LABELS = ["Todo", "In Progress", "Review", "Done"];
const DEFAULT_BACKLOG_COLUMN_LABELS = ["Backlog"];

export interface BoardProvisioningDeps {
  boardRepository: BoardRepository;
  boardColumnRepository: BoardColumnRepository;
}

function defaultColumnLabelsFor(type: BoardType | undefined): string[] {
  return type === "backlog" ? DEFAULT_BACKLOG_COLUMN_LABELS : DEFAULT_KANBAN_COLUMN_LABELS;
}

// The "create a board, then seed its type's default columns" sequence —
// previously duplicated between routes/workspaces.ts (seeding a new
// workspace's initial "Main" board, with its own separately-drifted column
// list) and routes/boards.ts (POST .../boards). Both now call this, and
// services/sprint-service.ts is its third caller — a sprint board
// automatically gets the same 4 Kanban columns as any other Kanban board,
// with no separate sprint-only column list to keep in sync.
export async function createBoardWithDefaultColumns(
  deps: BoardProvisioningDeps,
  workspaceId: string,
  input: CreateBoardRepositoryInput,
) {
  const board = await deps.boardRepository.create(workspaceId, input);
  for (const label of defaultColumnLabelsFor(board.type)) {
    await deps.boardColumnRepository.create(board.id, { label });
  }
  return board;
}

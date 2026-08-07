// Shared localStorage keys for "last viewed workspace/board", written by
// Sidebar/BoardTabs/BoardPage on every switch and read by BoardRedirect to
// send a user back to where they left off instead of always landing on the
// first workspace/board. Holds the workspace's `key` (e.g. "TP") and the
// board's `name` — the same human-readable identifiers the URL itself now
// uses — not database ids; a stale/unmatched value just falls back to
// "first available", the same graceful degradation as an id that no longer
// exists would have had.
export const LAST_WORKSPACE_STORAGE_KEY = "teampulse.lastWorkspaceKey";
export const LAST_BOARD_STORAGE_KEY = "teampulse.lastBoardName";

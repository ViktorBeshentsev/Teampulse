import { describe, expect, it } from "vitest";
import { columnBadgeClasses, COLUMN_BADGE_PALETTE } from "./columnColors";

describe("columnBadgeClasses", () => {
  it("returns the palette entry matching a position within range", () => {
    expect(columnBadgeClasses(0)).toBe(COLUMN_BADGE_PALETTE[0]);
    expect(columnBadgeClasses(3)).toBe(COLUMN_BADGE_PALETTE[3]);
  });

  it("cycles back to the start for positions beyond the palette's length", () => {
    expect(columnBadgeClasses(COLUMN_BADGE_PALETTE.length)).toBe(COLUMN_BADGE_PALETTE[0]);
    expect(columnBadgeClasses(COLUMN_BADGE_PALETTE.length + 1)).toBe(COLUMN_BADGE_PALETTE[1]);
  });
});

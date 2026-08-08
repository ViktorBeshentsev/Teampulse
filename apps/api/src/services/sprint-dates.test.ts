import { describe, expect, it } from "vitest";
import {
  addQuarters,
  computeSprintWindow,
  computeTargetSprintIndex,
  currentSprintIndex,
  firstQuarterOfNextYear,
  firstSprintIndexOfQuarter,
  lastSprintIndexOfQuarter,
  quarterLabelOf,
  sprintNumberInQuarter,
} from "./sprint-dates.js";

describe("computeSprintWindow", () => {
  it("sprint 0 starts on the first Monday on/after 2026-01-01", () => {
    expect(computeSprintWindow(0)).toEqual({
      sprintIndex: 0,
      startDate: "2026-01-05",
      endDate: "2026-01-18",
      quarterLabel: "2026Q1",
    });
  });

  it("assigns quarterLabel by the start date, even for a sprint whose window straddles a quarter boundary", () => {
    // Sprint 6 starts 2026-03-30 (Q1) but ends 2026-04-12 (in Q2) — its
    // quarterLabel/code must still be Q1, since it's assigned by the start.
    expect(computeSprintWindow(6)).toEqual({
      sprintIndex: 6,
      startDate: "2026-03-30",
      endDate: "2026-04-12",
      quarterLabel: "2026Q1",
    });
  });

  it("the next sprint after a quarter-straddling one starts the new quarter", () => {
    expect(computeSprintWindow(7)).toEqual({
      sprintIndex: 7,
      startDate: "2026-04-13",
      endDate: "2026-04-26",
      quarterLabel: "2026Q2",
    });
  });

  it("produces contiguous, non-overlapping 14-day windows", () => {
    const first = computeSprintWindow(10);
    const second = computeSprintWindow(11);
    const dayAfterFirstEnd = new Date(`${first.endDate}T00:00:00.000Z`);
    dayAfterFirstEnd.setUTCDate(dayAfterFirstEnd.getUTCDate() + 1);
    expect(second.startDate).toBe(dayAfterFirstEnd.toISOString().slice(0, 10));
  });
});

describe("computeTargetSprintIndex", () => {
  it("targets through the end of today's own quarter, for 2026-08-07 (Q3)", () => {
    expect(computeTargetSprintIndex(new Date(Date.UTC(2026, 7, 7)))).toBe(19);
  });

  it("is negative when referenceDate is in 2025 Q4, entirely before the epoch", () => {
    // Q4 2025 ends 2025-12-31, five days before the epoch (2026-01-05) — no
    // lookahead into the next quarter anymore, so this stays negative rather
    // than bridging into Q1 2026's sprint 0.
    const targetIndex = computeTargetSprintIndex(new Date(Date.UTC(2025, 10, 15)));
    expect(targetIndex).toBeLessThan(0);
  });

  it("is negative when referenceDate's own quarter ends before the epoch", () => {
    expect(computeTargetSprintIndex(new Date(Date.UTC(2025, 5, 1)))).toBeLessThan(0);
  });
});

describe("quarterLabelOf", () => {
  it("derives the calendar quarter of a plain date", () => {
    expect(quarterLabelOf(new Date(Date.UTC(2026, 7, 7)))).toBe("2026Q3");
    expect(quarterLabelOf(new Date(Date.UTC(2025, 10, 15)))).toBe("2025Q4");
  });
});

describe("addQuarters", () => {
  it("adds within the same year", () => {
    expect(addQuarters("2026Q1", 1)).toBe("2026Q2");
  });

  it("rolls over into the next year", () => {
    expect(addQuarters("2026Q4", 1)).toBe("2027Q1");
    expect(addQuarters("2026Q3", 2)).toBe("2027Q1");
  });

  it("goes backward, including across a year boundary", () => {
    expect(addQuarters("2026Q2", -1)).toBe("2026Q1");
    expect(addQuarters("2026Q1", -1)).toBe("2025Q4");
  });

  it("is a no-op for n=0", () => {
    expect(addQuarters("2026Q3", 0)).toBe("2026Q3");
  });
});

describe("lastSprintIndexOfQuarter / firstSprintIndexOfQuarter", () => {
  it("2026Q1 spans sprint indices 0 through 6 (sprint 6 straddles into Q2 but is labeled Q1)", () => {
    expect(firstSprintIndexOfQuarter("2026Q1")).toBe(0);
    expect(lastSprintIndexOfQuarter("2026Q1")).toBe(6);
  });

  it("2026Q2 picks up immediately after 2026Q1's last index", () => {
    expect(firstSprintIndexOfQuarter("2026Q2")).toBe(7);
  });

  it("firstSprintIndexOfQuarter and lastSprintIndexOfQuarter agree with computeSprintWindow's own labeling at the boundary", () => {
    const first = firstSprintIndexOfQuarter("2026Q3");
    const last = lastSprintIndexOfQuarter("2026Q2");
    expect(first).toBe(last + 1);
    expect(computeSprintWindow(last).quarterLabel).toBe("2026Q2");
    expect(computeSprintWindow(first).quarterLabel).toBe("2026Q3");
  });
});

describe("currentSprintIndex", () => {
  it("finds the sprint index whose window contains referenceDate — round-trips with computeSprintWindow", () => {
    for (const index of [0, 6, 13, 15, 25]) {
      const window = computeSprintWindow(index);
      expect(currentSprintIndex(new Date(`${window.startDate}T00:00:00.000Z`))).toBe(index);
      expect(currentSprintIndex(new Date(`${window.endDate}T00:00:00.000Z`))).toBe(index);
    }
  });

  it("is 15 for this environment's 'today' (2026-08-07), matching sprint 15's Aug 3-16 window", () => {
    expect(currentSprintIndex(new Date(Date.UTC(2026, 7, 7)))).toBe(15);
  });
});

describe("sprintNumberInQuarter", () => {
  it("is 1 for the first sprint of a quarter and increases within it", () => {
    expect(sprintNumberInQuarter(0)).toBe(1);
    expect(sprintNumberInQuarter(13)).toBe(1);
    expect(sprintNumberInQuarter(15)).toBe(3);
  });

  it("is 7 for the last (quarter-straddling) sprint of 2026Q1, then resets to 1 for the next quarter", () => {
    expect(sprintNumberInQuarter(6)).toBe(7);
    expect(sprintNumberInQuarter(7)).toBe(1);
  });

  it("matches sequential numbering across a full quarter (2026Q3: indices 13-19 -> S1-S7)", () => {
    const numbers = [13, 14, 15, 16, 17, 18, 19].map(sprintNumberInQuarter);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("firstQuarterOfNextYear", () => {
  it("returns Q1 of the following year regardless of which quarter it's called on", () => {
    expect(firstQuarterOfNextYear("2026Q1")).toBe("2027Q1");
    expect(firstQuarterOfNextYear("2026Q3")).toBe("2027Q1");
    expect(firstQuarterOfNextYear("2026Q4")).toBe("2027Q1");
  });
});

import { describe, expect, it } from "vitest";
import { computeSprintWindow, computeTargetSprintIndex } from "./sprint-dates.js";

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
  it("targets through the end of the quarter after today's, for 2026-08-07 (Q3)", () => {
    expect(computeTargetSprintIndex(new Date(Date.UTC(2026, 7, 7)))).toBe(25);
  });

  it("targets through Q1 2026's end when referenceDate is in 2025 Q4", () => {
    // Q4 2025 -> "next quarter" is Q1 2026, ending 2026-03-31 — sprint 0
    // (2026-01-05) is the only one that fits (n=6 starts 2026-03-30, still
    // within Q1's end).
    const targetIndex = computeTargetSprintIndex(new Date(Date.UTC(2025, 10, 15)));
    expect(targetIndex).toBe(6);
  });

  it("is negative when referenceDate's next-quarter window ends before the epoch", () => {
    expect(computeTargetSprintIndex(new Date(Date.UTC(2025, 5, 1)))).toBeLessThan(0);
  });
});

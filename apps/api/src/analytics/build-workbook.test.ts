import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { AnalyticsData } from "@teampulse/shared";
import { buildAnalyticsWorkbook } from "./build-workbook.js";

const SAMPLE_DATA: AnalyticsData = {
  workspaceId: "ws-1",
  generatedAt: "2026-01-01T00:00:00.000Z",
  statusCounts: [
    { status: "todo", label: "To Do", taskCount: 2 },
    { status: "in_progress", label: "In Progress", taskCount: 1 },
    { status: "review", label: "Review", taskCount: 0 },
    { status: "done", label: "Done", taskCount: 3 },
  ],
  byAssignee: [
    { assigneeId: "u1", assigneeName: "Alice", taskCount: 4, storyPoints: 13 },
    { assigneeId: null, assigneeName: "Unassigned", taskCount: 2, storyPoints: 5 },
  ],
  sprintPoints: [
    { sprintId: "s1", sprintCode: "2026Q1S1", sprintIndex: 0, totalStoryPoints: 8 },
    { sprintId: "s2", sprintCode: "2026Q1S2", sprintIndex: 1, totalStoryPoints: 10 },
  ],
  leadTime: { averageLeadTimeHours: 12.345, sampleSize: 4 },
};

describe("buildAnalyticsWorkbook", () => {
  it("builds Summary/By Assignee/Trend sheets with bold headers, sums, and correct column widths", async () => {
    const buffer = await buildAnalyticsWorkbook(SAMPLE_DATA);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheetNames = workbook.worksheets.map((sheet) => sheet.name);
    expect(sheetNames).toEqual(["Summary", "By Assignee", "Trend"]);

    const summary = workbook.getWorksheet("Summary")!;
    expect(summary.getRow(1).getCell(1).value).toBe("Status");
    expect(summary.getRow(1).font?.bold).toBe(true);
    expect(summary.getColumn(1).width).toBe(22);
    // header(1) + 4 statuses(2-5) + Total(6)
    expect(summary.getRow(6).getCell(1).value).toBe("Total");
    expect(summary.getRow(6).getCell(2).value).toBe(6);
    expect(summary.getRow(6).font?.bold).toBe(true);

    const byAssignee = workbook.getWorksheet("By Assignee")!;
    expect(byAssignee.getRow(1).font?.bold).toBe(true);
    // header(1) + Alice(2) + Unassigned(3) + Total(4)
    const totalRow = byAssignee.getRow(4);
    expect(totalRow.getCell(1).value).toBe("Total");
    expect(totalRow.getCell(2).value).toBe(6);
    expect(totalRow.getCell(3).value).toBe(18);
    expect(totalRow.font?.bold).toBe(true);

    const trend = workbook.getWorksheet("Trend")!;
    expect(trend.getRow(1).font?.bold).toBe(true);
    // header(1) + sprint1(2) + sprint2(3) + Total(4)
    const trendTotalRow = trend.getRow(4);
    expect(trendTotalRow.getCell(1).value).toBe("Total");
    expect(trendTotalRow.getCell(2).value).toBe(18);
    expect(trendTotalRow.font?.bold).toBe(true);
  });

  it("shows N/A for lead time when there is no sample", async () => {
    const buffer = await buildAnalyticsWorkbook({ ...SAMPLE_DATA, leadTime: { averageLeadTimeHours: null, sampleSize: 0 } });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const summary = workbook.getWorksheet("Summary")!;
    // header(1) + 4 statuses(2-5) + Total(6) + blank(7) + lead time(8)
    expect(summary.getRow(8).getCell(2).value).toBe("N/A");
  });
});

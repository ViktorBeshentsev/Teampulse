import ExcelJS from "exceljs";
import type { AnalyticsData } from "@teampulse/shared";

const BOLD = { bold: true } as const;

function formatLeadTime(data: AnalyticsData): string {
  const { leadTime } = data;
  if (leadTime.averageLeadTimeHours == null) {
    return "N/A";
  }
  return `${leadTime.averageLeadTimeHours.toFixed(1)} h (n=${leadTime.sampleSize})`;
}

// Three sheets — Summary, By Assignee, Trend — mirroring the sections shown
// on the Analytics page, each with a bold header row, explicit column widths,
// and a bold sum/total row where the column is numeric.
export async function buildAnalyticsWorkbook(data: AnalyticsData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TeamPulse";
  workbook.created = new Date(data.generatedAt);

  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { header: "Status", key: "label", width: 22 },
    { header: "Task Count", key: "taskCount", width: 14 },
  ];
  summary.getRow(1).font = BOLD;
  for (const statusCount of data.statusCounts) {
    summary.addRow({ label: statusCount.label, taskCount: statusCount.taskCount });
  }
  const totalTasks = data.statusCounts.reduce((sum, statusCount) => sum + statusCount.taskCount, 0);
  summary.addRow({ label: "Total", taskCount: totalTasks }).font = BOLD;
  summary.addRow({});
  summary.addRow({ label: "Average lead time (To Do -> Done)", taskCount: formatLeadTime(data) });

  const byAssignee = workbook.addWorksheet("By Assignee");
  byAssignee.columns = [
    { header: "Assignee", key: "assigneeName", width: 26 },
    { header: "Task Count", key: "taskCount", width: 14 },
    { header: "Story Points", key: "storyPoints", width: 14 },
  ];
  byAssignee.getRow(1).font = BOLD;
  for (const assignee of data.byAssignee) {
    byAssignee.addRow({
      assigneeName: assignee.assigneeName,
      taskCount: assignee.taskCount,
      storyPoints: assignee.storyPoints,
    });
  }
  byAssignee.addRow({
    assigneeName: "Total",
    taskCount: data.byAssignee.reduce((sum, assignee) => sum + assignee.taskCount, 0),
    storyPoints: data.byAssignee.reduce((sum, assignee) => sum + assignee.storyPoints, 0),
  }).font = BOLD;

  const trend = workbook.addWorksheet("Trend");
  trend.columns = [
    { header: "Sprint", key: "sprintCode", width: 18 },
    { header: "Total Story Points", key: "totalStoryPoints", width: 20 },
  ];
  trend.getRow(1).font = BOLD;
  for (const sprint of data.sprintPoints) {
    trend.addRow({ sprintCode: sprint.sprintCode, totalStoryPoints: sprint.totalStoryPoints });
  }
  trend.addRow({
    sprintCode: "Total",
    totalStoryPoints: data.sprintPoints.reduce((sum, sprint) => sum + sprint.totalStoryPoints, 0),
  }).font = BOLD;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

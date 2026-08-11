import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LeadTimeStatCard from "./LeadTimeStatCard";

describe("LeadTimeStatCard", () => {
  it("formats the average lead time to one decimal place with the sample size", () => {
    render(<LeadTimeStatCard leadTime={{ averageLeadTimeHours: 12.345, sampleSize: 4 }} />);

    expect(screen.getByText("12.3h")).toBeInTheDocument();
    expect(screen.getByText("4 tasks completed")).toBeInTheDocument();
  });

  it("shows N/A when there is no sample yet", () => {
    render(<LeadTimeStatCard leadTime={{ averageLeadTimeHours: null, sampleSize: 0 }} />);

    expect(screen.getByText("N/A")).toBeInTheDocument();
    expect(screen.getByText("0 tasks completed")).toBeInTheDocument();
  });

  it("uses singular 'task' for a sample size of one", () => {
    render(<LeadTimeStatCard leadTime={{ averageLeadTimeHours: 5, sampleSize: 1 }} />);

    expect(screen.getByText("1 task completed")).toBeInTheDocument();
  });
});

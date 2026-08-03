import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { usePriorityFilter } from "./usePriorityFilter";

describe("usePriorityFilter", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to all when nothing is stored", () => {
    const { result } = renderHook(() => usePriorityFilter());

    expect(result.current[0]).toBe("all");
  });

  it("restores a previously stored priority", () => {
    localStorage.setItem("teampulse.priorityFilter", "urgent");

    const { result } = renderHook(() => usePriorityFilter());

    expect(result.current[0]).toBe("urgent");
  });

  it("falls back to all for a corrupted stored value", () => {
    localStorage.setItem("teampulse.priorityFilter", "bogus");

    const { result } = renderHook(() => usePriorityFilter());

    expect(result.current[0]).toBe("all");
  });

  it("updates state and persists on change", () => {
    const { result } = renderHook(() => usePriorityFilter());

    act(() => {
      result.current[1]("high");
    });

    expect(result.current[0]).toBe("high");
    expect(localStorage.getItem("teampulse.priorityFilter")).toBe("high");
  });
});

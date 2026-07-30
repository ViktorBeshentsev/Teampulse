import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useStatusFilter } from "./useStatusFilter";

describe("useStatusFilter", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to all when nothing is stored", () => {
    const { result } = renderHook(() => useStatusFilter());

    expect(result.current[0]).toBe("all");
  });

  it("restores a previously stored status", () => {
    localStorage.setItem("teampulse.statusFilter", "done");

    const { result } = renderHook(() => useStatusFilter());

    expect(result.current[0]).toBe("done");
  });

  it("falls back to all for a corrupted stored value", () => {
    localStorage.setItem("teampulse.statusFilter", "bogus");

    const { result } = renderHook(() => useStatusFilter());

    expect(result.current[0]).toBe("all");
  });

  it("updates state and persists on change", () => {
    const { result } = renderHook(() => useStatusFilter());

    act(() => {
      result.current[1]("review");
    });

    expect(result.current[0]).toBe("review");
    expect(localStorage.getItem("teampulse.statusFilter")).toBe("review");
  });
});

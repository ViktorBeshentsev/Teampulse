import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSortOption } from "./useSortOption";

describe("useSortOption", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to 'default' when nothing is stored", () => {
    const { result } = renderHook(() => useSortOption());

    expect(result.current[0]).toBe("default");
  });

  it("restores a previously stored sort option", () => {
    localStorage.setItem("teampulse.sortOption", "priority");

    const { result } = renderHook(() => useSortOption());

    expect(result.current[0]).toBe("priority");
  });

  it("falls back to 'default' for a corrupted stored value", () => {
    localStorage.setItem("teampulse.sortOption", "bogus");

    const { result } = renderHook(() => useSortOption());

    expect(result.current[0]).toBe("default");
  });

  it("updates state and persists on change", () => {
    const { result } = renderHook(() => useSortOption());

    act(() => {
      result.current[1]("title");
    });

    expect(result.current[0]).toBe("title");
    expect(localStorage.getItem("teampulse.sortOption")).toBe("title");
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/github";
import { useCreateGithubIssue, usePrStatus } from "./useGithubIntegration";

vi.mock("../api/github");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useCreateGithubIssue", () => {
  beforeEach(() => {
    vi.mocked(api.createGithubIssue).mockReset();
  });

  it("creates the issue for the given task id", async () => {
    vi.mocked(api.createGithubIssue).mockResolvedValue({
      id: "1",
      title: "Task",
      workspaceId: "ws-1",
      columnId: "col-1",
      key: "TP-1",
      priority: "medium",
      githubIssueNumber: 42,
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateGithubIssue(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.createGithubIssue).toHaveBeenCalledWith("1");
  });
});

describe("usePrStatus", () => {
  beforeEach(() => {
    vi.mocked(api.getGithubPrStatus).mockReset();
  });

  it("fetches pr status when enabled", async () => {
    const status = { state: "open" as const, url: "https://github.com/o/r/pull/7", title: "Fix" };
    vi.mocked(api.getGithubPrStatus).mockResolvedValue(status);

    const { result } = renderHook(() => usePrStatus("1", true), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getGithubPrStatus).toHaveBeenCalledWith("1");
    expect(result.current.data).toEqual(status);
  });

  it("does not fetch when disabled", async () => {
    renderHook(() => usePrStatus("1", false), { wrapper: createWrapper() });

    expect(api.getGithubPrStatus).not.toHaveBeenCalled();
  });
});

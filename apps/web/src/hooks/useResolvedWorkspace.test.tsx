import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as workspacesApi from "../api/workspaces";
import { useResolvedWorkspace } from "./useResolvedWorkspace";

vi.mock("../api/workspaces");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

const WORKSPACE = { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" };

describe("useResolvedWorkspace", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockReset();
  });

  it("resolves the workspace matching the given key", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);

    const { result } = renderHook(() => useResolvedWorkspace("TP"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.workspace).toEqual(WORKSPACE);
    expect(result.current.isError).toBe(false);
  });

  it("reports an error once loaded when the key doesn't match anything", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);

    const { result } = renderHook(() => useResolvedWorkspace("NOPE"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.workspace).toBeUndefined();
    expect(result.current.isError).toBe(true);
  });

  it("is loading while the workspace list hasn't resolved yet", () => {
    vi.mocked(workspacesApi.listWorkspaces).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useResolvedWorkspace("TP"), { wrapper: createWrapper() });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.isError).toBe(false);
  });
});

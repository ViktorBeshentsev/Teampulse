import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/workspace-members";
import { useWorkspaceMembers } from "./useWorkspaceMembers";

vi.mock("../api/workspace-members");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper };
}

describe("useWorkspaceMembers", () => {
  beforeEach(() => {
    vi.mocked(api.listWorkspaceMembers).mockReset();
  });

  it("fetches the given workspace's members", async () => {
    const members = [{ id: "u-1", name: "Alice", email: "alice@example.com", createdAt: "", role: "regular" as const }];
    vi.mocked(api.listWorkspaceMembers).mockResolvedValue(members);

    const { result } = renderHook(() => useWorkspaceMembers("ws-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listWorkspaceMembers).toHaveBeenCalledWith("ws-1");
    expect(result.current.data).toEqual(members);
  });

  it("stays disabled and never fetches when workspaceId is undefined", () => {
    renderHook(() => useWorkspaceMembers(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.listWorkspaceMembers).not.toHaveBeenCalled();
  });
});

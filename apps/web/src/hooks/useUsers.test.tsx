import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/users";
import { useUsers } from "./useUsers";

vi.mock("../api/users");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useUsers", () => {
  beforeEach(() => {
    vi.mocked(api.listUsers).mockReset();
  });

  it("fetches the user list", async () => {
    const users = [{ id: "1", name: "Alice", email: "alice@example.com" }];
    vi.mocked(api.listUsers).mockResolvedValue(users);

    const { result } = renderHook(() => useUsers(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(users);
  });
});

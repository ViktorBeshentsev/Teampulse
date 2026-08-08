import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/users";
import { useResolvedUser, useUpdateUserRole, useUsers } from "./useUsers";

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
    const users = [{ id: "1", name: "Alice", email: "alice@example.com", createdAt: "", role: "regular" as const }];
    vi.mocked(api.listUsers).mockResolvedValue(users);

    const { result } = renderHook(() => useUsers(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(users);
  });
});

describe("useResolvedUser", () => {
  beforeEach(() => {
    vi.mocked(api.listUsers).mockReset();
  });

  const ADA = { id: "1", name: "Ada Lovelace", email: "ada@example.com", createdAt: "", role: "regular" as const };

  it("resolves a user by name with whitespace stripped", async () => {
    vi.mocked(api.listUsers).mockResolvedValue([ADA]);

    const { result } = renderHook(() => useResolvedUser("AdaLovelace"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.user).toEqual(ADA));
    expect(result.current.isError).toBe(false);
  });

  it("reports isError once the list has loaded and nothing matches", async () => {
    vi.mocked(api.listUsers).mockResolvedValue([ADA]);

    const { result } = renderHook(() => useResolvedUser("NoSuchUser"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.user).toBeUndefined();
  });
});

describe("useUpdateUserRole", () => {
  const ALICE = { id: "1", name: "Alice", email: "alice@example.com", createdAt: "", role: "regular" as const };

  beforeEach(() => {
    vi.mocked(api.updateUserRole).mockReset();
  });

  it("calls the API with the given id and role", async () => {
    const updated = { ...ALICE, role: "moderator" as const };
    vi.mocked(api.updateUserRole).mockResolvedValue(updated);

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: createWrapper() });
    result.current.mutate({ id: ALICE.id, input: { role: "moderator" } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.updateUserRole).toHaveBeenCalledWith(ALICE.id, { role: "moderator" });
  });
});

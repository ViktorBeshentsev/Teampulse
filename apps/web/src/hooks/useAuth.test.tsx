import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/auth";
import { useCurrentUser, useLogin, useLogout, useRegister, useUpdateProfile } from "./useAuth";

vi.mock("../api/auth");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useCurrentUser", () => {
  beforeEach(() => {
    vi.mocked(api.getCurrentUser).mockReset();
    vi.mocked(api.login).mockReset();
    vi.mocked(api.register).mockReset();
    vi.mocked(api.logout).mockReset();
  });

  it("resolves to null (not an error) when unauthenticated", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(null);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useCurrentUser(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.isError).toBe(false);
    expect(result.current.data).toBeNull();
  });

  it("resolves to the user when authenticated", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com", createdAt: "", role: "regular" as const };
    vi.mocked(api.getCurrentUser).mockResolvedValue(user);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useCurrentUser(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.data).toEqual(user));
  });
});

describe("useLogin", () => {
  it("writes the returned user into the ['auth','me'] cache on success", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com", createdAt: "", role: "regular" as const };
    vi.mocked(api.login).mockResolvedValue(user);

    const { Wrapper, queryClient } = createWrapper();
    const { result } = renderHook(() => useLogin(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ email: "ada@example.com", password: "password1" });
    });

    expect(api.login).toHaveBeenCalledWith({ email: "ada@example.com", password: "password1" });
    expect(queryClient.getQueryData(["auth", "me"])).toEqual(user);
  });
});

describe("useRegister", () => {
  it("writes the returned user into the ['auth','me'] cache on success", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com", createdAt: "", role: "regular" as const };
    vi.mocked(api.register).mockResolvedValue(user);

    const { Wrapper, queryClient } = createWrapper();
    const { result } = renderHook(() => useRegister(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "Ada", email: "ada@example.com", password: "password1" });
    });

    expect(api.register).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.com",
      password: "password1",
    });
    expect(queryClient.getQueryData(["auth", "me"])).toEqual(user);
  });
});

describe("useUpdateProfile", () => {
  it("writes the returned user into the ['auth','me'] cache on success", async () => {
    const user = {
      id: "1",
      name: "Ada",
      email: "ada@example.com",
      avatarUrl: "/uploads/abc.png",
      createdAt: "",
      role: "regular" as const,
    };
    vi.mocked(api.updateProfile).mockResolvedValue(user);

    const { Wrapper, queryClient } = createWrapper();
    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ avatarUrl: "/uploads/abc.png" });
    });

    expect(api.updateProfile).toHaveBeenCalledWith({ avatarUrl: "/uploads/abc.png" });
    expect(queryClient.getQueryData(["auth", "me"])).toEqual(user);
  });
});

describe("useLogout", () => {
  it("clears the query cache on success", async () => {
    vi.mocked(api.logout).mockResolvedValue(undefined);

    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(["tasks", "all", "all"], [{ id: "1" }]);
    queryClient.setQueryData(["auth", "me"], { id: "1", name: "Ada", email: "ada@example.com" });

    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(api.logout).toHaveBeenCalled();
    expect(queryClient.getQueryData(["tasks", "all", "all"])).toBeUndefined();
    expect(queryClient.getQueryData(["auth", "me"])).toBeUndefined();
  });
});

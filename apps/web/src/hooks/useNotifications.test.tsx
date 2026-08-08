import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/notifications";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "./useNotifications";

vi.mock("../api/notifications");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("useNotifications", () => {
  beforeEach(() => {
    vi.mocked(api.listNotifications).mockReset();
    vi.mocked(api.markNotificationRead).mockReset();
    vi.mocked(api.markAllNotificationsRead).mockReset();
  });

  it("fetches the notification list", async () => {
    const notifications = [
      {
        id: "n-1",
        type: "task_assigned" as const,
        createdAt: "",
        taskId: "t-1",
        taskKey: "TP-1",
        taskTitle: "Write docs",
      },
    ];
    vi.mocked(api.listNotifications).mockResolvedValue(notifications);

    const { result } = renderHook(() => useNotifications(), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(notifications);
  });

  it("useMarkNotificationRead invalidates notifications on success", async () => {
    vi.mocked(api.markNotificationRead).mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync("n-1");
    });

    expect(api.markNotificationRead).toHaveBeenCalledWith("n-1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
  });

  it("useMarkAllNotificationsRead invalidates notifications on success", async () => {
    vi.mocked(api.markAllNotificationsRead).mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(api.markAllNotificationsRead).toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
  });
});

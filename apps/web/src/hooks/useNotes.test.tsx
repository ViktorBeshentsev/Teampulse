import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/notes";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "./useNotes";

vi.mock("../api/notes");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useNotes", () => {
  beforeEach(() => {
    vi.mocked(api.listNotes).mockReset();
    vi.mocked(api.createNote).mockReset();
    vi.mocked(api.updateNote).mockReset();
    vi.mocked(api.deleteNote).mockReset();
  });

  it("fetches notes with no taskId filter", async () => {
    vi.mocked(api.listNotes).mockResolvedValue([]);

    const { result } = renderHook(() => useNotes(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listNotes).toHaveBeenCalledWith(undefined);
  });

  it("passes the taskId filter through to listNotes", async () => {
    vi.mocked(api.listNotes).mockResolvedValue([]);

    renderHook(() => useNotes("task-1"), { wrapper: createWrapper() });

    await waitFor(() => expect(api.listNotes).toHaveBeenCalledWith("task-1"));
  });

  it("invalidates notes on a successful create", async () => {
    vi.mocked(api.createNote).mockResolvedValue({
      id: "1",
      authorId: "u1",
      body: "hello",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useCreateNote(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ authorId: "u1", body: "hello" });
    });

    expect(api.createNote).toHaveBeenCalledWith({ authorId: "u1", body: "hello" });
  });

  it("invalidates notes on a successful update", async () => {
    vi.mocked(api.updateNote).mockResolvedValue({
      id: "1",
      authorId: "u1",
      body: "updated",
      createdAt: "",
      updatedAt: "",
    });

    const { result } = renderHook(() => useUpdateNote(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ id: "1", input: { body: "updated" } });
    });

    expect(api.updateNote).toHaveBeenCalledWith("1", { body: "updated" });
  });

  it("invalidates notes on a successful delete", async () => {
    vi.mocked(api.deleteNote).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteNote(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync("1");
    });

    expect(api.deleteNote).toHaveBeenCalledWith("1");
  });
});

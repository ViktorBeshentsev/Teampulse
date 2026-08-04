import { afterEach, describe, expect, it, vi } from "vitest";
import { createNote, deleteNote, listNotes, updateNote } from "./notes";

function mockFetchOnce(response: Partial<Response>) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => undefined,
    ...response,
  } as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listNotes", () => {
  it("requests /notes without a query when no taskId is given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listNotes();

    expect(fetchMock).toHaveBeenCalledWith("/notes");
  });

  it("appends a taskId query when given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listNotes("task-1");

    expect(fetchMock).toHaveBeenCalledWith("/notes?taskId=task-1");
  });
});

describe("createNote", () => {
  it("posts JSON and returns the parsed note", async () => {
    const note = { id: "1", body: "hello" };
    const fetchMock = mockFetchOnce({ json: async () => note });

    const result = await createNote({ authorId: "u1", body: "hello" });

    expect(fetchMock).toHaveBeenCalledWith("/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorId: "u1", body: "hello" }),
    });
    expect(result).toEqual(note);
  });
});

describe("updateNote", () => {
  it("patches the given note id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", body: "updated" }) });

    await updateNote("1", { body: "updated" });

    expect(fetchMock).toHaveBeenCalledWith("/notes/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: "updated" }),
    });
  });
});

describe("deleteNote", () => {
  it("sends a DELETE request and resolves with no content on 204", async () => {
    mockFetchOnce({ status: 204 });

    await expect(deleteNote("1")).resolves.toBeUndefined();
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listNotes()).rejects.toThrow("Request failed with status 500");
  });
});

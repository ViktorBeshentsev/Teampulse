import { afterEach, describe, expect, it, vi } from "vitest";
import { createSubtask, createTask, deleteTask, getTask, getTaskBoard, getTaskByKey, listTasks, updateTask } from "./tasks";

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

describe("listTasks", () => {
  it("requests /tasks without a query when no boardId is given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks();

    expect(fetchMock).toHaveBeenCalledWith("/tasks");
  });

  it("appends an encoded boardId query when given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks("board-1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks?boardId=board-1");
  });

  it("appends a priority query when given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks(undefined, "high");

    expect(fetchMock).toHaveBeenCalledWith("/tasks?priority=high");
  });

  it("combines boardId and priority queries when both are given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks("board-1", "urgent");

    expect(fetchMock).toHaveBeenCalledWith("/tasks?boardId=board-1&priority=urgent");
  });

  it("appends an epicId query when given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks(undefined, undefined, "epic-1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks?epicId=epic-1");
  });

  it("appends a parentTaskId query when given", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listTasks(undefined, undefined, undefined, "task-1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks?parentTaskId=task-1");
  });
});

describe("createSubtask", () => {
  it("posts JSON to the parent task's subtasks endpoint", async () => {
    const subtask = { id: "2", title: "Subtask", parentTaskId: "1" };
    const fetchMock = mockFetchOnce({ json: async () => subtask });

    const result = await createSubtask("1", { title: "Subtask" });

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1/subtasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Subtask" }),
    });
    expect(result).toEqual(subtask);
  });
});

describe("getTask", () => {
  it("requests /tasks/:id and returns the parsed task", async () => {
    const task = { id: "1", title: "New" };
    const fetchMock = mockFetchOnce({ json: async () => task });

    const result = await getTask("1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1");
    expect(result).toEqual(task);
  });
});

describe("getTaskByKey", () => {
  it("requests /tasks/key/:key (encoded) and returns the parsed task", async () => {
    const task = { id: "1", key: "TP-1" };
    const fetchMock = mockFetchOnce({ json: async () => task });

    const result = await getTaskByKey("TP-1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks/key/TP-1");
    expect(result).toEqual(task);
  });
});

describe("getTaskBoard", () => {
  it("requests /tasks/:id/board and returns the parsed board", async () => {
    const board = { id: "board-1", workspaceId: "ws-1", name: "Main", type: "kanban", position: 0 };
    const fetchMock = mockFetchOnce({ json: async () => board });

    const result = await getTaskBoard("1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1/board");
    expect(result).toEqual(board);
  });
});

describe("createTask", () => {
  it("posts JSON and returns the parsed task", async () => {
    const task = { id: "1", title: "New" };
    const fetchMock = mockFetchOnce({ json: async () => task });

    const result = await createTask({ title: "New", columnId: "col-1" });

    expect(fetchMock).toHaveBeenCalledWith("/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New", columnId: "col-1" }),
    });
    expect(result).toEqual(task);
  });
});

describe("updateTask", () => {
  it("patches the given task id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", columnId: "col-2" }) });

    await updateTask("1", { columnId: "col-2" });

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ columnId: "col-2" }),
    });
  });
});

describe("deleteTask", () => {
  it("sends a DELETE request and resolves with no content on 204", async () => {
    mockFetchOnce({ status: 204 });

    await expect(deleteTask("1")).resolves.toBeUndefined();
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listTasks()).rejects.toThrow("Request failed with status 500");
  });
});

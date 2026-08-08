import { afterEach, describe, expect, it, vi } from "vitest";
import { listUsers, updateUserRole } from "./users";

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

describe("listUsers", () => {
  it("requests /users and returns the parsed list", async () => {
    const users = [{ id: "1", name: "Alice", email: "alice@example.com" }];
    const fetchMock = mockFetchOnce({ json: async () => users });

    const result = await listUsers();

    expect(fetchMock).toHaveBeenCalledWith("/users");
    expect(result).toEqual(users);
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listUsers()).rejects.toThrow("Request failed with status 500");
  });
});

describe("updateUserRole", () => {
  it("PATCHes /users/:id/role with the new role and returns the updated user", async () => {
    const updated = { id: "1", name: "Alice", email: "alice@example.com", role: "moderator" };
    const fetchMock = mockFetchOnce({ json: async () => updated });

    const result = await updateUserRole("1", { role: "moderator" });

    expect(fetchMock).toHaveBeenCalledWith("/users/1/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "moderator" }),
    });
    expect(result).toEqual(updated);
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 403 });

    await expect(updateUserRole("1", { role: "admin" })).rejects.toThrow("Request failed with status 403");
  });
});

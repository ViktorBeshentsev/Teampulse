import { afterEach, describe, expect, it, vi } from "vitest";
import { listUsers } from "./users";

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

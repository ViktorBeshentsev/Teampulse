import { afterEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser, login, logout, register, updateProfile } from "./auth";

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

describe("register", () => {
  it("posts JSON with credentials included and returns the parsed user", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com" };
    const fetchMock = mockFetchOnce({ status: 201, json: async () => user });

    const result = await register({ name: "Ada", email: "ada@example.com", password: "password1" });

    expect(fetchMock).toHaveBeenCalledWith("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name: "Ada", email: "ada@example.com", password: "password1" }),
    });
    expect(result).toEqual(user);
  });

  it("throws on a non-ok response", async () => {
    mockFetchOnce({ ok: false, status: 409 });

    await expect(
      register({ name: "Ada", email: "ada@example.com", password: "password1" }),
    ).rejects.toThrow("Request failed with status 409");
  });
});

describe("login", () => {
  it("posts JSON with credentials included and returns the parsed user", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com" };
    const fetchMock = mockFetchOnce({ json: async () => user });

    const result = await login({ email: "ada@example.com", password: "password1" });

    expect(fetchMock).toHaveBeenCalledWith("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: "ada@example.com", password: "password1" }),
    });
    expect(result).toEqual(user);
  });

  it("throws on a non-ok response", async () => {
    mockFetchOnce({ ok: false, status: 401 });

    await expect(login({ email: "ada@example.com", password: "wrong" })).rejects.toThrow(
      "Request failed with status 401",
    );
  });
});

describe("logout", () => {
  it("posts to /auth/logout with credentials included and resolves on 204", async () => {
    const fetchMock = mockFetchOnce({ status: 204 });

    await expect(logout()).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith("/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  });
});

describe("getCurrentUser", () => {
  it("returns the parsed user on success with credentials included", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com" };
    const fetchMock = mockFetchOnce({ json: async () => user });

    const result = await getCurrentUser();

    expect(fetchMock).toHaveBeenCalledWith("/auth/me", { credentials: "include" });
    expect(result).toEqual(user);
  });

  it("returns null on a 401 without throwing", async () => {
    mockFetchOnce({ ok: false, status: 401 });

    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("throws on other non-ok responses", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(getCurrentUser()).rejects.toThrow("Request failed with status 500");
  });
});

describe("updateProfile", () => {
  it("patches JSON with credentials included and returns the parsed user", async () => {
    const user = { id: "1", name: "Ada", email: "ada@example.com", createdAt: "" };
    const fetchMock = mockFetchOnce({ json: async () => user });

    const result = await updateProfile({ avatarUrl: "/uploads/abc.png" });

    expect(fetchMock).toHaveBeenCalledWith("/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ avatarUrl: "/uploads/abc.png" }),
    });
    expect(result).toEqual(user);
  });

  it("throws on a non-ok response", async () => {
    mockFetchOnce({ ok: false, status: 400 });

    await expect(updateProfile({ avatarUrl: "/uploads/abc.png" })).rejects.toThrow(
      "Request failed with status 400",
    );
  });
});

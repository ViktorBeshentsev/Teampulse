import { describe, expect, it } from "vitest";
import { DuplicateEmailError, InMemoryUserRepository } from "./user-repository.js";

describe("InMemoryUserRepository", () => {
  it("creates a user and lists it without exposing the password hash", async () => {
    const repo = new InMemoryUserRepository();

    const user = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect(user).toEqual({
      id: expect.any(String),
      name: "Alice",
      email: "alice@example.com",
      createdAt: expect.any(String),
      role: "admin",
    });
    expect(await repo.list()).toEqual([user]);
  });

  it("makes the first user admin and every subsequent one regular", async () => {
    const repo = new InMemoryUserRepository();

    const first = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    const second = await repo.create({ name: "Bob", email: "bob@example.com", passwordHash: "hash" });

    expect(first.role).toBe("admin");
    expect(second.role).toBe("regular");
  });

  it("lists users ordered by name", async () => {
    const repo = new InMemoryUserRepository();
    await repo.create({ name: "Bob", email: "bob@example.com", passwordHash: "hash" });
    await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect((await repo.list()).map((u) => u.name)).toEqual(["Alice", "Bob"]);
  });

  it("gets a user by id without exposing the password hash", async () => {
    const repo = new InMemoryUserRepository();
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("finds a user by email including the password hash", async () => {
    const repo = new InMemoryUserRepository();
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const found = await repo.findByEmail("alice@example.com");

    expect(found).toEqual({ ...created, passwordHash: "hash" });
  });

  it("returns undefined from findByEmail when no user matches", async () => {
    const repo = new InMemoryUserRepository();
    expect(await repo.findByEmail("missing@example.com")).toBeUndefined();
  });

  it("throws DuplicateEmailError when creating a user with an existing email", async () => {
    const repo = new InMemoryUserRepository();
    await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    await expect(
      repo.create({ name: "Alice Two", email: "alice@example.com", passwordHash: "hash2" }),
    ).rejects.toThrow(DuplicateEmailError);
  });

  it("updates a user's avatarUrl", async () => {
    const repo = new InMemoryUserRepository();
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const updated = await repo.update(created.id, { avatarUrl: "/uploads/abc.png" });

    expect(updated).toEqual({ ...created, avatarUrl: "/uploads/abc.png" });
    expect(await repo.get(created.id)).toEqual(updated);
  });

  it("clears a user's avatarUrl with an explicit null", async () => {
    const repo = new InMemoryUserRepository();
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    await repo.update(created.id, { avatarUrl: "/uploads/abc.png" });

    const cleared = await repo.update(created.id, { avatarUrl: null });

    expect(cleared).toEqual(created);
    expect((await repo.get(created.id))?.avatarUrl).toBeUndefined();
  });

  it("returns undefined when updating a missing user", async () => {
    const repo = new InMemoryUserRepository();
    expect(await repo.update("missing", { avatarUrl: "/uploads/abc.png" })).toBeUndefined();
  });

  it("sets a user's role", async () => {
    const repo = new InMemoryUserRepository();
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const updated = await repo.setRole(created.id, "moderator");

    expect(updated?.role).toBe("moderator");
    expect((await repo.get(created.id))?.role).toBe("moderator");
  });

  it("returns undefined when setting the role of a missing user", async () => {
    const repo = new InMemoryUserRepository();
    expect(await repo.setRole("missing", "admin")).toBeUndefined();
  });
});

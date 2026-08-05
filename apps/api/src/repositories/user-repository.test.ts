import { describe, expect, it } from "vitest";
import { DuplicateEmailError, InMemoryUserRepository } from "./user-repository.js";

describe("InMemoryUserRepository", () => {
  it("creates a user and lists it without exposing the password hash", async () => {
    const repo = new InMemoryUserRepository();

    const user = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect(user).toEqual({ id: expect.any(String), name: "Alice", email: "alice@example.com" });
    expect(await repo.list()).toEqual([user]);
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
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresUserRepository } from "./postgres-user-repository.js";
import { DuplicateEmailError } from "./user-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresUserRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresUserRepository;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresUserRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, task_events, users RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("lists users ordered by name", async () => {
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Bob', 'bob@example.com')", [
      crypto.randomUUID(),
    ]);
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [
      crypto.randomUUID(),
    ]);

    const users = await repo.list();

    expect(users.map((u) => u.name)).toEqual(["Alice", "Bob"]);
  });

  it("returns an empty list when there are no users", async () => {
    expect(await repo.list()).toEqual([]);
  });

  it("creates a user and does not expose the password hash", async () => {
    const user = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect(user).toEqual({
      id: expect.any(String),
      name: "Alice",
      email: "alice@example.com",
      createdAt: expect.any(String),
      avatarUrl: undefined,
      role: "admin",
    });
  });

  it("makes the first user admin and every subsequent one regular", async () => {
    const first = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    const second = await repo.create({ name: "Bob", email: "bob@example.com", passwordHash: "hash" });

    expect(first.role).toBe("admin");
    expect(second.role).toBe("regular");
  });

  it("gets a user by id", async () => {
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.get(crypto.randomUUID())).toBeUndefined();
  });

  it("finds a user by email including the password hash", async () => {
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const found = await repo.findByEmail("alice@example.com");

    expect(found).toEqual({ ...created, passwordHash: "hash" });
  });

  it("returns undefined from findByEmail when no user matches", async () => {
    expect(await repo.findByEmail("missing@example.com")).toBeUndefined();
  });

  it("throws DuplicateEmailError when the email is already registered", async () => {
    await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    await expect(
      repo.create({ name: "Alice Two", email: "alice@example.com", passwordHash: "hash2" }),
    ).rejects.toThrow(DuplicateEmailError);
  });

  it("updates a user's avatarUrl", async () => {
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const updated = await repo.update(created.id, { avatarUrl: "/uploads/abc.png" });

    expect(updated).toEqual({ ...created, avatarUrl: "/uploads/abc.png" });
    expect((await repo.get(created.id))?.avatarUrl).toBe("/uploads/abc.png");
  });

  it("clears a user's avatarUrl with an explicit null", async () => {
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    await repo.update(created.id, { avatarUrl: "/uploads/abc.png" });

    const cleared = await repo.update(created.id, { avatarUrl: null });

    expect(cleared).toEqual(created);
    expect((await repo.get(created.id))?.avatarUrl).toBeUndefined();
  });

  it("returns undefined when updating a missing user", async () => {
    expect(await repo.update(crypto.randomUUID(), { avatarUrl: "/uploads/abc.png" })).toBeUndefined();
  });

  it("sets a user's role", async () => {
    const created = await repo.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const updated = await repo.setRole(created.id, "moderator");

    expect(updated?.role).toBe("moderator");
    expect((await repo.get(created.id))?.role).toBe("moderator");
  });

  it("returns undefined when setting the role of a missing user", async () => {
    expect(await repo.setRole(crypto.randomUUID(), "admin")).toBeUndefined();
  });
});

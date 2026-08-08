import type pg from "pg";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { User, UserRole } from "@teampulse/shared";
import { usersTable } from "../db/drizzle-schema.js";
import type { AuthUser, UserRepository } from "./user-repository.js";
import { DuplicateEmailError } from "./user-repository.js";

type UserRow = typeof usersTable.$inferSelect;

function mapRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    avatarUrl: row.avatarUrl ?? undefined,
    role: row.role as UserRole,
  };
}

function mapAuthRow(row: UserRow): AuthUser {
  return { ...mapRow(row), passwordHash: row.passwordHash };
}

// Postgres unique-violation error code, raised on the `users.email` UNIQUE
// constraint when two registrations race for the same email.
const UNIQUE_VIOLATION = "23505";

export class PostgresUserRepository implements UserRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(): Promise<User[]> {
    const rows = await this.db.select().from(usersTable).orderBy(usersTable.name);
    return rows.map(mapRow);
  }

  async get(id: string): Promise<User | undefined> {
    const [row] = await this.db.select().from(usersTable).where(eq(usersTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async findByEmail(email: string): Promise<AuthUser | undefined> {
    const [row] = await this.db.select().from(usersTable).where(eq(usersTable.email, email));
    return row ? mapAuthRow(row) : undefined;
  }

  async create(input: { name: string; email: string; passwordHash: string }): Promise<User> {
    try {
      // The very first user ever registered becomes admin, so there's
      // always someone able to grant roles to everyone who registers after
      // them.
      const [{ value: existingCount }] = await this.db.select({ value: count() }).from(usersTable);
      const role: UserRole = existingCount === 0 ? "admin" : "regular";
      const [row] = await this.db
        .insert(usersTable)
        .values({
          id: crypto.randomUUID(),
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          createdAt: new Date(),
          role,
        })
        .returning();
      return mapRow(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateEmailError(input.email);
      }
      throw error;
    }
  }

  async update(id: string, input: { avatarUrl: string | null }): Promise<User | undefined> {
    const [row] = await this.db
      .update(usersTable)
      .set({ avatarUrl: input.avatarUrl })
      .where(eq(usersTable.id, id))
      .returning();
    return row ? mapRow(row) : undefined;
  }

  async setRole(id: string, role: UserRole): Promise<User | undefined> {
    const [row] = await this.db.update(usersTable).set({ role }).where(eq(usersTable.id, id)).returning();
    return row ? mapRow(row) : undefined;
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && error.code === UNIQUE_VIOLATION) {
    return true;
  }
  // drizzle-orm wraps the underlying pg error in a DrizzleQueryError,
  // exposing the original as `.cause` rather than re-throwing it directly.
  return "cause" in error && isUniqueViolation(error.cause);
}

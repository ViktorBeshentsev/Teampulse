import type pg from "pg";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { User } from "@teampulse/shared";
import { usersTable } from "../db/drizzle-schema.js";
import type { AuthUser, UserRepository } from "./user-repository.js";
import { DuplicateEmailError } from "./user-repository.js";

type UserRow = typeof usersTable.$inferSelect;

function mapRow(row: UserRow): User {
  return { id: row.id, name: row.name, email: row.email };
}

function mapAuthRow(row: UserRow): AuthUser {
  return { id: row.id, name: row.name, email: row.email, passwordHash: row.passwordHash };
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
      const [row] = await this.db
        .insert(usersTable)
        .values({
          id: crypto.randomUUID(),
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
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

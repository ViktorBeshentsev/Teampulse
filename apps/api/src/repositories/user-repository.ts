import type pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { User } from "@teampulse/shared";
import { usersTable } from "../db/drizzle-schema.js";

export interface UserRepository {
  list(): Promise<User[]>;
}

export class PostgresUserRepository implements UserRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(): Promise<User[]> {
    return this.db.select().from(usersTable).orderBy(usersTable.name);
  }
}

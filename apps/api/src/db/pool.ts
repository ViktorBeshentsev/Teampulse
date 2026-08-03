import pg from "pg";

const { Pool } = pg;

const DEFAULT_DATABASE_URL = "postgresql://user:password@localhost:5432/teampulse";

export function createPool(): pg.Pool {
  return new Pool({ connectionString: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL });
}

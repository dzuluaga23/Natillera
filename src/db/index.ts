import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  natilleraPool?: Pool;
  natilleraDb?: NodePgDatabase<typeof schema>;
};

function createPool() {
  const { DATABASE_URL } = getEnv();

  return new Pool({
    connectionString: DATABASE_URL,
    max: process.env.NODE_ENV === "production" ? 10 : 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    // Supabase usa pgbouncer en modo transaction. node-postgres envía
    // sentencias sin nombre por defecto, así que no hace falta desactivar nada.
  });
}

const pool = globalForDb.natilleraPool ?? createPool();

export const db = globalForDb.natilleraDb ?? drizzle(pool, { schema });

if (process.env.NODE_ENV !== "production") {
  globalForDb.natilleraPool = pool;
  globalForDb.natilleraDb = db;
}

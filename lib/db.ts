
import { Pool } from "pg";

// Managed PostgreSQL providers (Neon, Supabase, Railway, Render, etc.)
// expose a single DATABASE_URL, usually with sslmode=require. Local
// development can keep using the individual PG* variables.
const connectionString = process.env.DATABASE_URL?.trim();

const sslEnabled =
  process.env.PGSSL === "true" ||
  process.env.PGSSLMODE === "require" ||
  (connectionString?.includes("sslmode=require") ?? false);

const ssl = sslEnabled
  ? {
      rejectUnauthorized:
        process.env.PGSSL_REJECT_UNAUTHORIZED !== "false",
    }
  : undefined;

const pool = connectionString
  ? new Pool({ connectionString, ssl })
  : new Pool({
      host: process.env.PGHOST || "localhost",
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE,
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      ssl,
    });

// Idle clients can be dropped by the database or a network interruption.
// Without an error listener, node-postgres emits an uncaught exception and
// takes the whole application process down.
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

export default pool;

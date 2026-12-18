import { neon, Pool } from "@neondatabase/serverless";
import fs from "fs/promises";
import path from "path";

let cachedSql = null;
let cachedUrl = null;
let schemaInitPromise = null;

/**
 * Resolve the PostgreSQL connection string from environment variables.
 * Supports Neon (DATABASE_URL / NEON_DATABASE_URL) and Netlify env conventions.
 */
export function getDatabaseUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.NETLIFY_DATABASE_URL ||
    ""
  ).trim();
}

/**
 * Check whether a live Neon PostgreSQL connection string is configured.
 */
export function isDatabaseConfigured() {
  const url = getDatabaseUrl();
  return Boolean(url && (url.startsWith("postgres://") || url.startsWith("postgresql://")));
}

/**
 * Get the singleton Neon serverless SQL client (HTTP transport).
 * Ideal for both Netlify Serverless Functions and Render Node.js servers.
 */
export function getSqlClient() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not configured.");
  }

  if (!cachedSql || cachedUrl !== url) {
    cachedSql = neon(url);
    cachedUrl = url;
    schemaInitPromise = null;
  }
  return cachedSql;
}

/**
 * Ensure all PostgreSQL tables and indexes exist (idempotent cold-start setup).
 */
export async function ensureSchema() {
  if (!isDatabaseConfigured()) return false;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    const sql = getSqlClient();
    const schemaPath = path.join(process.cwd(), "db", "schema.sql");
    const rawSql = await fs.readFile(schemaPath, "utf8");

    // Strip line comments and split by semicolon into executable statements
    const cleaned = rawSql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");

    const statements = cleaned
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await sql.query(stmt, []);
    }
    return true;
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

/**
 * Execute a parameterized PostgreSQL query ($1, $2, ...).
 * Automatically ensures schema exists on first run.
 */
export async function query(text, params = []) {
  await ensureSchema();
  const sql = getSqlClient();
  return sql.query(text, params);
}

/**
 * Execute multiple operations inside an ACID PostgreSQL transaction via Pool.
 */
export async function withTransaction(callback) {
  await ensureSchema();
  const url = getDatabaseUrl();
  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

/**
 * Return connection metadata for dashboard and settings status cards.
 */
export function getDatabaseStatus() {
  const configured = isDatabaseConfigured();
  const url = getDatabaseUrl();
  let hostLabel = null;
  if (configured) {
    try {
      const parsed = new URL(url);
      hostLabel = parsed.hostname;
    } catch {
      hostLabel = "neon-postgresql";
    }
  }

  return {
    mode: configured ? "neon_postgres" : "demo_local",
    provider: configured ? "Neon PostgreSQL" : "Local JSON Fallback",
    database: configured ? "PostgreSQL (Neon)" : "Local JSON",
    isConfigured: configured,
    host: hostLabel,
    environment: process.env.NODE_ENV || "development",
    platform: process.env.RENDER ? "Render" : process.env.NETLIFY ? "Netlify" : "Node.js",
  };
}

import fs from "node:fs";
import path from "node:path";
import { Pool, types, type PoolClient } from "pg";
import { PG_SCHEMA_SQL, SCHEMA_SQL } from "./schema";
import { seedDatabase } from "./seed";
import type { DbClient, SqlParam } from "./types";

// Parse PostgreSQL BIGINT (int8) and NUMERIC/DECIMAL into JS numbers cleanly
types.setTypeParser(20, (val: string) => Number(val));
types.setTypeParser(1700, (val: string) => Number(val));
// Keep DATE values as plain YYYY-MM-DD strings (no UTC timezone shift)
types.setTypeParser(1082, (val: string) => val);

type SqliteDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: SqlParam[]): unknown[];
    get(...params: SqlParam[]): unknown;
    run(...params: SqlParam[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  };
};

const globalForDb = globalThis as unknown as {
  __carewellPgPool?: Pool;
  __carewellPgInitPromise?: Promise<void>;
  __carewellSqliteDb?: SqliteDb;
  __carewellSqliteInitPromise?: Promise<DbClient>;
};

export function isPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Converts SQLite-style `?` placeholders (outside single-quoted strings)
 * to PostgreSQL `$1, $2, ...` and translates `datetime('now')` to `CURRENT_TIMESTAMP`.
 */
function toPgSql(sql: string): string {
  const normalized = sql.replace(/datetime\(\s*'now'\s*\)/gi, "CURRENT_TIMESTAMP");
  let out = "";
  let idx = 0;
  let inSingle = false;
  let buffer = "";

  const flushCode = () => {
    if (buffer) {
      out += buffer.replace(/\bLIKE\b/gi, "ILIKE");
      buffer = "";
    }
  };

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "'") {
      if (!inSingle) {
        flushCode();
        inSingle = true;
        out += ch;
      } else if (normalized[i + 1] === "'") {
        out += "''";
        i++;
      } else {
        inSingle = false;
        out += ch;
      }
      continue;
    }
    if (!inSingle && ch === "?") {
      flushCode();
      idx += 1;
      out += `$${idx}`;
    } else if (!inSingle) {
      buffer += ch;
    } else {
      out += ch;
    }
  }
  flushCode();

  return out;
}

function wrapPgExecutor(executor: Pool | PoolClient): DbClient {
  return {
    dialect: "postgres",
    async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const res = await executor.query(toPgSql(sql), cleanParams);
      return res.rows as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const res = await executor.query(toPgSql(sql), cleanParams);
      return (res.rows[0] as T) ?? undefined;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const res = await executor.query(toPgSql(sql), cleanParams);
      return { changes: res.rowCount ?? 0 };
    },
    async insert(sql: string, params: SqlParam[] = []): Promise<number> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const pgSql = /\bRETURNING\b/i.test(sql) ? toPgSql(sql) : `${toPgSql(sql).replace(/;\s*$/, "")} RETURNING id`;
      const res = await executor.query(pgSql, cleanParams);
      return Number((res.rows[0] as { id?: number | string } | undefined)?.id ?? 0);
    },
    async exec(sql: string): Promise<void> {
      await executor.query(sql);
    },
  };
}

function wrapSqlite(db: SqliteDb): DbClient {
  return {
    dialect: "sqlite",
    async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      return db.prepare(sql).all(...cleanParams) as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      return (db.prepare(sql).get(...cleanParams) as T) ?? undefined;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const res = db.prepare(sql).run(...cleanParams);
      return { changes: Number(res.changes ?? 0) };
    },
    async insert(sql: string, params: SqlParam[] = []): Promise<number> {
      const cleanParams = params.map((p) => (p === undefined ? null : p));
      const res = db.prepare(sql).run(...cleanParams);
      return Number(res.lastInsertRowid ?? 0);
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },
  };
}

function getPgPool(): Pool {
  if (!globalForDb.__carewellPgPool) {
    const connectionString = process.env.DATABASE_URL!.trim();
    const isLocal =
      /localhost|127\.0\.0\.1/i.test(connectionString) ||
      /sslmode=disable/i.test(connectionString);

    globalForDb.__carewellPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalForDb.__carewellPgPool;
}

async function ensurePgReady(): Promise<DbClient> {
  const pool = getPgPool();
  if (!globalForDb.__carewellPgInitPromise) {
    globalForDb.__carewellPgInitPromise = (async () => {
      const client = await pool.connect();
      try {
        await client.query(PG_SCHEMA_SQL);
        // Advisory lock avoids double-seeding on concurrent Vercel cold starts
        await client.query("SELECT pg_advisory_lock(88421001)");
        try {
          const tx = wrapPgExecutor(client);
          await client.query("BEGIN");
          try {
            await seedDatabase(tx, false);
            await client.query("COMMIT");
          } catch (err) {
            await client.query("ROLLBACK");
            throw err;
          }
        } finally {
          await client.query("SELECT pg_advisory_unlock(88421001)");
        }
      } finally {
        client.release();
      }
    })().catch((err) => {
      globalForDb.__carewellPgInitPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__carewellPgInitPromise;
  return wrapPgExecutor(pool);
}

async function ensureSqliteReady(): Promise<DbClient> {
  if (!globalForDb.__carewellSqliteInitPromise) {
    globalForDb.__carewellSqliteInitPromise = (async () => {
      const configured = process.env.DATABASE_PATH || "./data/hms.db";
      const dbPath = path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });

      // Dynamic import keeps Vercel serverless bundles free of node:sqlite when DATABASE_URL is set
      const sqliteMod = (await import(/* webpackIgnore: true */ "node:sqlite")) as {
        DatabaseSync: new (file: string) => SqliteDb;
      };
      const raw = new sqliteMod.DatabaseSync(dbPath);
      raw.exec("PRAGMA journal_mode = WAL;");
      raw.exec("PRAGMA foreign_keys = ON;");
      raw.exec(SCHEMA_SQL);

      const client = wrapSqlite(raw);
      raw.exec("BEGIN TRANSACTION");
      try {
        await seedDatabase(client, false);
        raw.exec("COMMIT");
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }

      globalForDb.__carewellSqliteDb = raw;
      return client;
    })().catch((err) => {
      globalForDb.__carewellSqliteInitPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__carewellSqliteInitPromise;
}

export async function getDb(): Promise<DbClient> {
  if (isPostgres()) {
    return ensurePgReady();
  }
  return ensureSqliteReady();
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  if (isPostgres()) {
    await ensurePgReady();
    const client = await getPgPool().connect();
    try {
      await client.query("BEGIN");
      const result = await fn(wrapPgExecutor(client));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  const db = await ensureSqliteReady();
  await db.exec("BEGIN TRANSACTION");
  try {
    const result = await fn(db);
    await db.exec("COMMIT");
    return result;
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}

export async function logActivity(
  entityType: string,
  entityId: string,
  action: string,
  description: string,
  actorName: string | null = null
): Promise<void> {
  try {
    const db = await getDb();
    await db.run(
      "INSERT INTO activity_logs (entity_type, entity_id, action, description, actor_name) VALUES (?, ?, ?, ?, ?)",
      [entityType, entityId, action, description, actorName]
    );
  } catch {
    // Non-critical logging should not fail primary mutations
  }
}

export async function nextCode(
  table: "patients" | "appointments" | "admissions" | "bills" | "payments" | "doctors",
  column: string,
  prefix: string,
  startAt = 1001,
  client?: DbClient
): Promise<string> {
  const db = client ?? (await getDb());
  const rows = await db.all<{ code: string }>(
    `SELECT ${column} as code FROM ${table} WHERE ${column} LIKE ?`,
    [`${prefix}-%`]
  );

  let maxNum = startAt - 1;
  for (const r of rows) {
    const match = String(r.code).match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

export type { DbClient, SqlParam };

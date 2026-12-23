import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";
import { seedDatabase } from "./seed";

const globalForDb = globalThis as unknown as {
  __carewellDb?: DatabaseSync;
};

function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH || "./data/hms.db";
  return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  if (globalForDb.__carewellDb) {
    return globalForDb.__carewellDb;
  }

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);
  seedDatabase(db, false);

  globalForDb.__carewellDb = db;
  return db;
}

export function logActivity(
  entityType: string,
  entityId: string,
  action: string,
  description: string,
  actorName: string | null = null
): void {
  try {
    const db = getDb();
    db.prepare(
      "INSERT INTO activity_logs (entity_type, entity_id, action, description, actor_name) VALUES (?, ?, ?, ?, ?)"
    ).run(entityType, entityId, action, description, actorName);
  } catch {
    // Non-critical logging should not fail primary mutations
  }
}

export function nextCode(
  table: "patients" | "appointments" | "admissions" | "bills" | "payments" | "doctors",
  column: string,
  prefix: string,
  startAt = 1001
): string {
  const db = getDb();
  const rows = db
    .prepare(`SELECT ${column} as code FROM ${table} WHERE ${column} LIKE ?`)
    .all(`${prefix}-%`) as { code: string }[];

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

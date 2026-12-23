import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";
import { seedDatabase } from "./seed";

const configured = process.env.DATABASE_PATH || "./data/hms.db";
const dbPath = path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(SCHEMA_SQL);

const force = process.argv.includes("--force");
const seeded = seedDatabase(db, force);
console.log(seeded ? `Seeded database at ${dbPath}` : `Database already seeded at ${dbPath} (use --force to reset)`);

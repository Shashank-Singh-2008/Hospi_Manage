import { getDb, isPostgres, withTransaction } from "./index";
import { seedDatabase } from "./seed";

async function main() {
  const force = process.argv.includes("--force");
  await getDb();
  if (force) {
    const seeded = await withTransaction((tx) => seedDatabase(tx, true));
    console.log(
      seeded
        ? `Reset and seeded ${isPostgres() ? "PostgreSQL" : "SQLite"} database.`
        : "Database unchanged."
    );
  } else {
    console.log(`${isPostgres() ? "PostgreSQL" : "SQLite"} database schema verified and seeded (pass --force to reset).`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

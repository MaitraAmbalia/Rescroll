import "dotenv/config";
import { DatabaseSync } from "node:sqlite";
import { readMigrationFiles } from "drizzle-orm/migrator";

const db = new DatabaseSync(process.env.DATABASE_URL ?? "file:./data/bookmark.db");

try {
  db.exec(`CREATE TABLE IF NOT EXISTS __drizzle_migrations (
    id INTEGER PRIMARY KEY,
    hash TEXT NOT NULL,
    created_at NUMERIC NOT NULL
  )`);
  db.exec("BEGIN IMMEDIATE");
  try {
    const latest = db.prepare("SELECT MAX(created_at) AS timestamp FROM __drizzle_migrations").get().timestamp;
    const record = db.prepare("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)");
    for (const migration of readMigrationFiles({ migrationsFolder: "./drizzle" })) {
      if (latest !== null && migration.folderMillis <= latest) continue;
      for (const statement of migration.sql) db.exec(statement);
      record.run(migration.hash, migration.folderMillis);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log("SQLite migrations applied.");
} finally {
  db.close();
}

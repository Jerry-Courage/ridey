const fs = require("node:fs/promises");
const path = require("node:path");
const dotenv = require("dotenv");
const { Client } = require("@neondatabase/serverless");

async function main() {
  dotenv.config({ path: path.resolve(process.cwd(), ".env.local"), quiet: true });
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing from the server environment.");

  const migrationDirectory = path.resolve(process.cwd(), "database/migrations");
  const migrationFiles = (await fs.readdir(migrationDirectory))
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort((a, b) => Number(a.match(/^\d+/)?.[0]) - Number(b.match(/^\d+/)?.[0]));
  if (!migrationFiles.length) throw new Error("No numbered database migrations were found.");
  const client = new Client({ connectionString });
  process.stdout.write(`Found ${migrationFiles.length} numbered migration(s). Connecting to Neon…\n`);

  try {
    await client.connect();
    await client.query("BEGIN");
    for (const file of migrationFiles) {
      const migration = await fs.readFile(path.join(migrationDirectory, file), "utf8");
      await client.query(migration);
      process.stdout.write(`Applied ${file}\n`);
    }
    await client.query("COMMIT");
    process.stdout.write("Ridey database migrations applied.\n");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* Connection may already be closed. */ }
    process.stderr.write("Migration failed. Check Neon connectivity and the SQL error in the local terminal.\n");
    if (error && typeof error === "object" && "code" in error) {
      process.stderr.write(`Database error code: ${String(error.code)}\n`);
    }
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => undefined);
  }
}

const migrationTimeout = setTimeout(() => {
  process.stderr.write("Migration timed out while connecting to Neon or applying SQL. No success was reported.\n");
  process.exit(1);
}, 30_000);

main().then(() => clearTimeout(migrationTimeout)).catch((error) => {
  clearTimeout(migrationTimeout);
  process.stderr.write(`Migration runner failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
});

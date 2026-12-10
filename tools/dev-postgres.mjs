// Runs a real PostgreSQL server for local development, with no system install.
// Data lives in tools/.pgdata and survives restarts. Stop it with Ctrl+C.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const databaseDir = path.join(path.dirname(fileURLToPath(import.meta.url)), ".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "stylemate",
  password: "stylemate",
  port: 5433,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
  onLog: () => {},
});

const firstRun = !existsSync(path.join(databaseDir, "PG_VERSION"));
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) {
  await pg.createDatabase("stylemate");
  await pg.createDatabase("stylemate_test");
}
console.log("PostgreSQL ready: postgresql://stylemate:stylemate@localhost:5433/stylemate");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);

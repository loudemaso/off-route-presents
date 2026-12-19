// Local Next sessions use an isolated, persistent Postgres directory.
import { NetlifyDB } from "@netlify/database-dev";
import { BlobsServer } from "@netlify/blobs/server";
import { spawn } from "node:child_process";
import { once } from "node:events";
if (process.env.NETLIFY || process.env.CONTEXT === "production")
  throw Error("Local development only");
const root = process.env.LOCAL_TEST_ROOT ?? ".netlify";
const db = new NetlifyDB({ directory: root + "/local-fields" });
const token = crypto.randomUUID();
const blobs = new BlobsServer({
  directory: root + "/local-preview-images",
  token,
  logger: () => {},
});
try {
  const { port } = await blobs.start();
  const url = await db.start();
  await db.applyMigrations("netlify/database/migrations");
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        LOCAL_BLOBS_PORT: String(port),
        LOCAL_BLOBS_TOKEN: token,
        NETLIFY_DB_URL: url,
        NETLIFY_DB_DRIVER: "server",
      },
    },
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => child.kill(signal));
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  await Promise.all([db.stop(), blobs.stop()]);
}

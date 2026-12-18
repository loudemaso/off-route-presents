import { getDatabase, type DatabaseConnection } from "@netlify/database";
// Never use a deploy ID as the data key. Netlify selects the database branch.

let database: DatabaseConnection | undefined;
export async function disconnect() {
  const current = database;
  database = undefined;
  await current?.pool.end();
}
export function sqlClient() {
  if (
    !process.env.LAB_DEPLOY ||
    (process.env.CONTEXT === "production" &&
      process.env.SITE_MODE !== "live") ||
    (process.env.LAB_DEPLOY === "local" && process.env.NETLIFY)
  )
    throw Error("Preview only");
  database ??= getDatabase();
  return database.sql;
}

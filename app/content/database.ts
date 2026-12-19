import { checkStorage } from "../environment.ts";
import { getDatabase, type DatabaseConnection } from "@netlify/database";
// Never use a deploy ID as the data key. Netlify selects the database branch.

let database: DatabaseConnection | undefined;
export async function disconnect() {
  const current = database;
  database = undefined;
  await current?.pool.end();
}
export function sqlClient() {
  checkStorage();
  database ??= getDatabase();
  return database.sql;
}

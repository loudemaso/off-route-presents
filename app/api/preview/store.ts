import { getDatabase, type DatabaseConnection } from "@netlify/database";
import { createHash, randomUUID } from "node:crypto";
import { base, validKey, type State, type Key } from "../../fields";

// Never use a deploy ID as the data key. Netlify selects the database branch.
const site = "off-route-presents/react-refactor";
let database: DatabaseConnection | undefined;
function sqlClient() {
  if (
    !process.env.LAB_DEPLOY ||
    process.env.CONTEXT === "production" ||
    (process.env.LAB_DEPLOY === "local" && process.env.NETLIFY)
  )
    throw Error("Preview only");
  database ??= getDatabase();
  return database.sql;
}

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
// The owner can re-create an invitation. Neither bearer token is stored.
export const invitation = (owner: string) =>
  digest("editor:" + owner)
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

export async function create() {
  const id = randomUUID(),
    token = randomUUID(),
    editor = invitation(token);
  const sql = sqlClient();
  await sql`INSERT INTO field_workspaces
    (site_id, workspace_id, owner_hash, editor_hash)
    VALUES (${site}, ${id}, ${digest(token)}, ${digest(editor)})`;
  return { id, token, editor, admin: true, state: base };
}

type RecordRow = {
  revision: number;
  admin: boolean;
  authorized: boolean;
  field_key: string | null;
  value: string | null;
  locked: boolean | null;
};

// A matching idle poll only needs the authorized workspace row, never its pictures.
export async function read(id: string, token: string, knownRevision = -1) {
  const hash = digest(token);
  const sql = sqlClient();
  const rows = await sql<RecordRow>`
    SELECT revision, owner_hash = ${hash} AS admin,
      ${hash} IN (owner_hash, editor_hash) AS authorized,
      field_key, value, locked
    FROM field_workspaces w LEFT JOIN content_fields f
      ON (w.site_id, w.workspace_id) = (f.site_id, f.workspace_id)
      AND w.revision <> ${knownRevision}::bigint
      AND ${hash} IN (owner_hash, editor_hash)
    WHERE w.site_id = ${site} AND w.workspace_id = ${id}`;
  if (!rows.length) return null;
  const { revision, admin, authorized } = rows[0];
  if (revision === knownRevision) return { admin, authorized, state: null };
  const state: State = { revision, locks: { ...base.locks }, edits: {} };
  for (const { field_key: key, value, locked } of rows) {
    if (!validKey(key)) continue;
    if (value !== null) state.edits[key] = value;
    if (locked !== null) state.locks[key] = locked;
  }
  return { state, admin, authorized };
}

// The revision check and the field change form one atomic SQL statement.
// If a lock/save/reset intervened, no rows change. Re-read permissions before retry.
export async function write(
  id: string,
  state: State,
  key: Key | null,
  admin: boolean,
) {
  const sql = sqlClient();
  const revision = state.revision;
  if (key === null) {
    const rows = await sql`
      WITH accepted AS (
        UPDATE field_workspaces SET revision = revision + 1
        WHERE site_id = ${site} AND workspace_id = ${id} AND revision = ${revision}
        RETURNING site_id, workspace_id
      ), cleared AS (
        DELETE FROM content_fields f USING accepted a
        WHERE (f.site_id, f.workspace_id) = (a.site_id, a.workspace_id)
      )
      SELECT 1 FROM accepted`;
    return rows.length === 1;
  }
  const rows = await sql`
    WITH accepted AS (
      UPDATE field_workspaces SET revision = revision + 1
      WHERE site_id = ${site} AND workspace_id = ${id} AND revision = ${revision}
      RETURNING site_id, workspace_id
    )
    INSERT INTO content_fields (site_id, workspace_id, field_key, value, locked, updated_by)
    SELECT site_id, workspace_id, ${key}, ${state.edits[key] ?? null},
      ${state.locks[key] ?? null}::boolean, ${admin ? "admin" : "editor"} FROM accepted
    ON CONFLICT (site_id, workspace_id, field_key) DO UPDATE SET
      value = EXCLUDED.value, locked = EXCLUDED.locked,
      updated_at = now(), updated_by = EXCLUDED.updated_by
    RETURNING field_key`;
  return rows.length === 1;
}

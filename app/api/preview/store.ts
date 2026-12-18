import { getDatabase, type DatabaseConnection } from "@netlify/database";
import { createHash, randomUUID } from "node:crypto";
import {
  site,
  fields,
  fieldKeys,
  validKey,
  type State,
  type Key,
} from "../../fields";

// Never use a deploy ID as the data key. Netlify selects the database branch.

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

// The catalog is immutable for a deploy. A cold start reads PostgreSQL once.
// A failed load can retry and never falls back to writable, unregistered keys.
let seed: Promise<State> | undefined;
export function catalogState() {
  return (seed ??= loadCatalog().catch((error) => {
    seed = undefined;
    throw error;
  }));
}
async function loadCatalog(): Promise<State> {
  const sql = sqlClient();
  const rows = await sql<{
    field_key: string;
    default_value: string;
    default_locked: boolean;
    kind: string;
    instance_id: string;
    component_type: string;
    property_name: string;
    max_length: number;
  }>`
 SELECT field_key,default_value,default_locked,kind,instance_id,component_type,property_name,max_length
 FROM site_fields JOIN site_components USING(site_id,instance_id)
 WHERE site_id=${site} AND source='static'`;
  const state: State = {
    revision: 0,
    defaults: {},
    locks: {},
    groups: {},
    edits: {},
  };
  for (const row of rows) {
    const key = row.field_key;
    if (!validKey(key)) continue; // Retired declarations remain archived.
    const f = fields[key];
    if (
      row.kind !== f.kind ||
      row.instance_id !== f.instance ||
      row.component_type !== f.type ||
      row.property_name !== f.property ||
      row.max_length !== f.max
    )
      throw Error("Component schema mismatch: " + key);
    state.defaults[key] = row.default_value;
    if (row.default_locked) state.locks[key] = true;
  }
  if (Object.keys(state.defaults).length !== fieldKeys.length)
    throw Error("Incomplete Field registration");
  return state;
}

export async function create() {
  const base = await catalogState();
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
  group_id: string | null;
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
      field_key, value, locked, group_id
    FROM field_workspaces w LEFT JOIN (
      SELECT site_id,workspace_id,field_key,value,locked,NULL::text AS group_id FROM content_fields
      UNION ALL
      SELECT site_id,workspace_id,NULL,NULL,NULL,scope_id FROM component_locks
    ) f ON (w.site_id, w.workspace_id) = (f.site_id, f.workspace_id)
      AND w.revision <> ${knownRevision}::bigint
      AND ${hash} IN (owner_hash, editor_hash)
    WHERE w.site_id = ${site} AND w.workspace_id = ${id}`;
  if (!rows.length) return null;
  const { revision, admin, authorized } = rows[0];
  if (revision === knownRevision) return { admin, authorized, state: null };
  const base = await catalogState();
  const state: State = {
    ...base,
    revision,
    locks: { ...base.locks },
    groups: {},
    edits: {},
  };
  for (const { field_key: key, value, locked, group_id } of rows) {
    if (group_id) state.groups[group_id] = true;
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
  action: "save" | "lock" | "reset",
  group: string | null,
) {
  const sql = sqlClient();
  const actor = admin ? "admin" : "editor";
  const value = key && !group ? (state.edits[key] ?? null) : null;
  const locked = group
    ? !!state.groups[group]
    : key
      ? (state.locks[key] ?? null)
      : null;
  const result = await sql`
    WITH accepted AS (
      UPDATE field_workspaces SET revision=revision+1
      WHERE site_id=${site} AND workspace_id=${id} AND revision=${state.revision}
      RETURNING site_id,workspace_id,revision
    ), cleared AS (
      DELETE FROM content_fields f USING accepted a
      WHERE ${action}::text='reset' AND (f.site_id,f.workspace_id)=(a.site_id,a.workspace_id)
    ), released AS (
      DELETE FROM component_locks g USING accepted a
      WHERE (g.site_id,g.workspace_id)=(a.site_id,a.workspace_id)
        AND (${action}::text='reset' OR (g.scope_id=${group} AND ${locked}::boolean=false))
    ), restricted AS (
      INSERT INTO component_locks(site_id,workspace_id,scope_id)
      SELECT site_id,workspace_id,${group}::text FROM accepted
      WHERE ${group}::text IS NOT NULL AND ${locked}::boolean=true
      ON CONFLICT DO NOTHING
    ), changed AS (
      INSERT INTO content_fields(site_id,workspace_id,field_key,value,locked,updated_by)
      SELECT site_id,workspace_id,${key}::text,${value}::text,${locked}::boolean,${actor}::text
      FROM accepted WHERE ${key}::text IS NOT NULL AND ${group}::text IS NULL
      ON CONFLICT(site_id,workspace_id,field_key) DO UPDATE SET
        value=EXCLUDED.value,locked=EXCLUDED.locked,updated_at=now(),updated_by=EXCLUDED.updated_by
    )
    INSERT INTO content_history(site_id,workspace_id,revision,action,subject,actor,value,locked)
    SELECT site_id,workspace_id,revision,${action},${group ?? key ?? "workspace"},${actor},
      ${action === "save" ? value : null}::text,${locked}::boolean FROM accepted RETURNING revision`;
  return result.length === 1;
}

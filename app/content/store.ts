import { sqlClient } from "./database.ts";
import { environment } from "../environment.ts";
import {
  site,
  fields,
  validKey,
  scopeId,
  type State,
  type Key,
} from "../fields.ts";

export const publicWorkspace = environment.workspace;
let ready: Promise<void> | undefined;
async function ensureWorkspace() {
  const sql = sqlClient();
  await sql`INSERT INTO field_workspaces (site_id,workspace_id,owner_hash,editor_hash)
    VALUES (${site},${publicWorkspace},'identity:admin','identity:editor')
    ON CONFLICT (site_id,workspace_id) DO NOTHING`;
}
// Read just the requested registrations. Defaults are owned by PostgreSQL
// once inserted. Kind and property identity are checked for unsafe remapping.
// The workspace query below reads current locks, edits and revision together.
async function catalogState(keys: Key[]) {
  if (!keys.length)
    return { revision: 0, defaults: {}, locks: {}, groups: {}, edits: {} };
  const sql = sqlClient();
  const rows = await sql<{
    field_key: string;
    default_value: string;
    default_locked: boolean;
    kind: string;
    instance_id: string;
    property_name: string;
    component_type: string;
  }>`
 SELECT field_key,default_value,default_locked,kind,instance_id,property_name,component_type
 FROM site_fields JOIN site_components USING(site_id,instance_id)
 WHERE site_id=${site} AND source='static' AND field_key IN
 (SELECT jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb))`;
  const state: State = {
    revision: 0,
    defaults: {},
    locks: {},
    groups: {},
    edits: {},
  };
  for (const row of rows) {
    const k = row.field_key;
    if (!validKey(k)) continue;
    const f = fields[k];
    if (
      row.kind !== f.kind ||
      row.instance_id !== f.instance ||
      row.component_type !== f.type ||
      row.property_name !== f.property
    )
      throw Error("Component schema mismatch: " + k);
    state.defaults[k] = row.default_value;
    if (row.default_locked) state.locks[k] = true;
  }
  if (Object.keys(state.defaults).length !== keys.length)
    throw Error("Incomplete registration");
  return state;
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
export async function read(
  keys: Key[],
  role: "admin" | "editor",
  knownRevision = -1,
) {
  const id = publicWorkspace;
  ready ??= ensureWorkspace().catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  const hash = "identity:" + role;
  const scopes = [
    ...new Set(
      keys.flatMap((k) => [scopeId(k, "type"), scopeId(k, "instance")]),
    ),
  ];
  const sql = sqlClient();
  const rows = await sql<RecordRow>`
    SELECT revision, owner_hash = ${hash} AS admin,
      ${hash} IN (owner_hash, editor_hash) AS authorized,
      field_key, value, locked, group_id
    FROM field_workspaces w LEFT JOIN (
      SELECT site_id,workspace_id,field_key,value,locked,NULL::text AS group_id FROM content_fields
      WHERE site_id=${site} AND workspace_id=${id} AND field_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb))
      UNION ALL
      SELECT site_id,workspace_id,NULL,NULL,NULL,scope_id FROM component_locks
      WHERE site_id=${site} AND workspace_id=${id} AND scope_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(scopes)}::jsonb))
    ) f ON (w.site_id, w.workspace_id) = (f.site_id, f.workspace_id)
      AND w.revision <> ${knownRevision}::bigint
      AND ${hash} IN (owner_hash, editor_hash)
    WHERE w.site_id = ${site} AND w.workspace_id = ${id}`;
  if (!rows.length) return null;
  const { revision, admin, authorized } = rows[0];
  if (!authorized || revision === knownRevision)
    return { admin, authorized, state: null };
  const base = await catalogState(keys);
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
// If a lock or save intervened, no rows change. Re-read permissions before retry.
export async function write(
  state: State,
  key: Key,
  admin: boolean,
  action: "save" | "lock",
  group: string | null,
) {
  const sql = sqlClient();
  const id = publicWorkspace;
  const actor = admin ? "admin" : "editor";
  const value = group ? null : (state.edits[key] ?? null);
  const locked = group ? !!state.groups[group] : (state.locks[key] ?? null);
  const result = await sql`
    WITH accepted AS (
      UPDATE field_workspaces SET revision=revision+1
      WHERE site_id=${site} AND workspace_id=${id} AND revision=${state.revision}
      RETURNING site_id,workspace_id,revision
    ), released AS (
      DELETE FROM component_locks g USING accepted a
      WHERE (g.site_id,g.workspace_id)=(a.site_id,a.workspace_id)
        AND g.scope_id=${group} AND ${locked}::boolean=false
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
    SELECT site_id,workspace_id,revision,${action},${group ?? key},${actor},
      ${action === "save" ? value : null}::text,${locked}::boolean FROM accepted RETURNING revision`;
  return result.length === 1;
}

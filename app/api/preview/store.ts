import { sqlClient } from "../../content/database.ts";
export { disconnect } from "../../content/database.ts";

import { externalize } from "../../content/media.ts";
import { createHash, randomUUID } from "node:crypto";
import {
  site,
  fields,
  validKey,
  scopeId,
  type State,
  type Key,
} from "../../fields.ts";

// Never use the production workspace for dev, even on a database branch
// initialized from a copy of production. The browser cannot select this ID.
const devSite = process.env.SITE_MODE === "dev";
export const publicWorkspace = devSite
  ? "bdaa2eb7-a9cc-4780-a382-91329a889716"
  : "28e05163-bad8-45d3-8098-9ee8a188c883";
let devReady: Promise<void> | undefined;
async function ensureDevWorkspace() {
  const sql = sqlClient();
  await sql`INSERT INTO field_workspaces (site_id,workspace_id,owner_hash,editor_hash)
    VALUES (${site},${publicWorkspace},'identity:admin','identity:editor')
    ON CONFLICT (site_id,workspace_id) DO NOTHING`;
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
// The owner can re-create an invitation. Neither bearer token is stored.
export const invitation = (owner: string) =>
  digest("editor:" + owner)
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

// Read just the requested registrations. Defaults are owned by PostgreSQL
// once inserted. Kind and property identity are checked for unsafe remapping.
// The workspace query below reads current locks, edits and revision together.
export async function catalogState(keys: Key[]) {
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
export async function create(keys: Key[]) {
  const state = await catalogState(keys);
  const id = randomUUID(),
    token = randomUUID(),
    editor = invitation(token);
  const sql = sqlClient();
  await sql`INSERT INTO field_workspaces (site_id,workspace_id,owner_hash,editor_hash)
 VALUES (${site},${id},${digest(token)},${digest(editor)})`;
  return { id, token, editor, admin: true, state };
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
  id: string,
  token: string,
  keys: Key[],
  knownRevision = -1,
  verifiedRole?: "admin" | "editor",
) {
  // Only the server can supply a verified role. Workspace credentials are
  // never valid for the shared site, even in a database copied for preview.
  if (verifiedRole && id !== publicWorkspace)
    throw Error("Unexpected workspace");
  if (devSite && verifiedRole) {
    devReady ??= ensureDevWorkspace().catch((error) => {
      devReady = undefined;
      throw error;
    });
    await devReady;
  }
  const hash = verifiedRole ? "identity:" + verifiedRole : digest(token);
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

// Authenticated, bounded and restartable. A concurrent edit can never be
// overwritten. Repacking the exact same asset leaves user revisions intact.
export async function migrateImages(id: string) {
  const sql = sqlClient();
  const pending = await sql<{ value: string }>`
 SELECT value FROM (
 SELECT value FROM content_fields WHERE site_id=${site} AND workspace_id=${id}
 AND value LIKE '{"src":"data:image/%' AND field_key IN (SELECT field_key FROM site_fields WHERE site_id=${site} AND kind='picture')
 UNION ALL
 SELECT value FROM content_history WHERE site_id=${site} AND workspace_id=${id}
 AND value LIKE '{"src":"data:image/%' AND subject IN (SELECT field_key FROM site_fields WHERE site_id=${site} AND kind='picture')
 ) images LIMIT 4`;
  for (const value of new Set(pending.map((r) => r.value))) {
    const ref = await externalize(id, JSON.parse(value));
    if (!ref) throw Error("Invalid legacy upload");
    await sql`WITH replaced AS (
   UPDATE content_fields SET value=${ref} WHERE site_id=${site} AND workspace_id=${id} AND value=${value}
   AND field_key IN (SELECT field_key FROM site_fields WHERE site_id=${site} AND kind='picture')
  )
  UPDATE content_history SET value=${ref} WHERE site_id=${site} AND workspace_id=${id} AND value=${value}
   AND subject IN (SELECT field_key FROM site_fields WHERE site_id=${site} AND kind='picture')`;
  }
  return { more: pending.length === 4, changed: pending.length > 0 };
}

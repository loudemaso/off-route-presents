import { randomUUID } from "node:crypto";
import { site } from "../fields.ts";
import { sqlClient } from "./database.ts";
import type { Store } from "@netlify/blobs";

// Reserve before touching storage, including deduplicated retries. A concurrent
// claim blocks uploads until deletion finishes or the lease expires.
export async function reserve(id: string, hash: string) {
  const sql = sqlClient();
  const accepted =
    await sql`INSERT INTO preview_media(site_id,workspace_id,digest)
 VALUES (${site},${id},${hash})
 ON CONFLICT(site_id,workspace_id,digest) DO UPDATE SET
 protect_until=now()+interval '30 days', claim=NULL
 WHERE preview_media.claim IS NULL OR preview_media.protect_until<now()
 RETURNING digest`;
  if (!accepted.length)
    throw Error("Image maintenance in progress. Please retry.");
}
export async function sweep(id: string, blobs: Store) {
  const sql = sqlClient();
  const due = await sql`INSERT INTO preview_media_scans(site_id,workspace_id)
 VALUES (${site},${id}) ON CONFLICT(site_id,workspace_id) DO UPDATE
 SET scanned_at=now() WHERE preview_media_scans.scanned_at<now()-interval '1 day'
 RETURNING workspace_id`;
  if (!due.length) return 0;
  // Start the full grace period on first discovery of pre-registry objects.
  const prefix = id + "-";
  // The local filesystem emulator only supports directory prefixes. Filter
  // every result by the exact workspace prefix in both environments.
  for await (const page of blobs.list({
    prefix: process.env.LAB_DEPLOY === "local" ? undefined : prefix,
    paginate: true,
  })) {
    const hashes = page.blobs
      .filter((b) => b.key.startsWith(prefix))
      .map((b) => b.key.slice(prefix.length))
      .filter((h) => /^[a-f0-9]{64}$/.test(h));
    if (hashes.length)
      await sql`INSERT INTO preview_media(site_id,workspace_id,digest)
   SELECT ${site},${id},jsonb_array_elements_text(${JSON.stringify(hashes)}::jsonb)
   ON CONFLICT DO NOTHING`;
  }
  // Keep every saved revision, even if its component was retired. Match the
  // reference in text without assuming that old values are all valid JSON.
  const claim = randomUUID();
  const rows = await sql<{ digest: string }>`WITH candidates AS (
 SELECT digest FROM preview_media m
 WHERE site_id=${site} AND workspace_id=${id} AND protect_until<now()
 AND NOT EXISTS(SELECT FROM content_fields f WHERE f.site_id=m.site_id AND f.workspace_id=m.workspace_id AND strpos(f.value,'media:'||m.digest)>0)
 AND NOT EXISTS(SELECT FROM content_history h WHERE h.site_id=m.site_id AND h.workspace_id=m.workspace_id AND strpos(h.value,'media:'||m.digest)>0)
 AND NOT EXISTS(SELECT FROM site_fields s WHERE s.site_id=m.site_id AND strpos(s.default_value,'media:'||m.digest)>0)
 ORDER BY protect_until LIMIT 12 FOR UPDATE SKIP LOCKED)
 UPDATE preview_media SET claim=${claim},protect_until=now()+interval '1 hour'
 WHERE site_id=${site} AND workspace_id=${id} AND digest IN (SELECT digest FROM candidates)
 RETURNING digest`;
  for (const { digest } of rows) {
    await blobs.delete(prefix + digest);
    await sql`DELETE FROM preview_media WHERE site_id=${site} AND workspace_id=${id}
       AND digest=${digest} AND claim=${claim}`;
  }
  return rows.length;
}

import { site } from "../fields.ts";
import { sqlClient } from "./database.ts";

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

import {
  ContentValidationError,
  recordValidationFailure,
} from "../../validation.mjs";
import { authenticated, privateHeaders } from "../../auth.mjs";
import { api, sources, loadPage, preparePage } from "../../notion.mjs";
import { isProduction, writableStore } from "../../content-store.mjs";
import { PUBLISHED_KEY, publishRecord } from "../../published-content.mjs";
import { defaultProperties } from "../../publishing-defaults.mjs";

// Only clear previously published selections. Retry interrupted writebacks on
// webhook redelivery, without repeating an image upload or changing Status.
async function clearOldBanners(store, fetchPage, updatePage) {
  const snapshot = await store.get(PUBLISHED_KEY, { type: "json" });
  for (const record of Object.values(snapshot.records)) {
    if (record.kind !== "gallery" || !record.clearBanner) continue;
    const row = await fetchPage(record.id);
    if (row.parent?.data_source_id !== sources.gallery || row.archived || row.in_trash ||
        row.properties.Status?.status?.name !== "Published" ||
        !row.properties["Homepage Banner"]?.checkbox ||
        row.last_edited_time !== record.revision) continue;
    const latest = await store.get(PUBLISHED_KEY, { type: "json" });
    const pending = latest.records[record.id];
    if (pending?.clearBanner && pending.revision === record.revision)
      await updatePage(record.id, { "Homepage Banner": { checkbox: false } });
  }
}

export function createPublisher({
  fetchPage = (id) => api("pages/" + id),
  openStore = writableStore,
  load = loadPage,
  prepare = load === loadPage ? preparePage : async () => null,
  authorize = authenticated,
  updatePage = (id, properties) => api("pages/" + id, { properties }, "PATCH"),
} = {}) {
  return async function publishContent(request, context) {
    if (!authorize(request))
      return new Response("Unauthorized", {
        status: 401,
        headers: privateHeaders,
      });
    let payload;
    try {
      payload = await request.json();
    } catch {
      return new Response("Invalid JSON", {
        status: 400,
        headers: privateHeaders,
      });
    }
    const id = payload.data?.id || payload.page_id;
    if (!/^[a-f0-9-]{32,36}$/i.test(id || ""))
      return new Response("Missing page ID", {
        status: 400,
        headers: privateHeaders,
      });
    let page = await fetchPage(id);
    const kind = Object.keys(sources).find(
      (key) => sources[key] === page.parent?.data_source_id,
    );
    if (!kind)
      return new Response("Page is outside Off Route tables", {
        status: 403,
        headers: privateHeaders,
      });
    const store = await openStore(context);
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        let published =
          !page.archived &&
          !page.in_trash &&
          page.properties.Status?.status?.name === "Published";
        if (published) {
          const eventTime = payload.data?.last_edited_time;
          const publishedAt =
            eventTime &&
            Number.isFinite(Date.parse(eventTime)) &&
            eventTime <= page.last_edited_time
              ? eventTime
              : page.last_edited_time;
          const properties = await defaultProperties(
            store,
            page,
            kind,
            publishedAt,
          );
          if (Object.keys(properties).length) {
            await updatePage(id, properties);
            // Read current content and status after writeback; never publish a
            // stale pre-write copy or use a property write to toggle Status.
            page = await fetchPage(id);
            continue;
          }
        }
        const prepared = published ? await prepare(page, store) : null;
        const previous = (await store.get(PUBLISHED_KEY, {type: "json"}))?.records?.[page.id];
        if (previous && previous.revision >= page.last_edited_time && (published ? previous.fingerprint === prepared?.fingerprint && Boolean(prepared) : !previous.item)) {
          if (kind === "gallery" && previous.item?.homepageBanner)
            await clearOldBanners(store, fetchPage, updatePage);
          return Response.json({applied:false, unchanged:true}, {headers:privateHeaders});
        }
        const unchanged = published && prepared && previous?.fingerprint === prepared.fingerprint;
        const item = published ? (unchanged ? previous.item : await load(page, store, prepared)) : null;
        const latest = await fetchPage(id);
        if (latest.last_edited_time !== page.last_edited_time) {
          page = latest;
          continue;
        }
        const applied = await publishRecord(store, {
          kind,
          id: page.id,
          revision: page.last_edited_time,
          item,
          ...(prepared && {fingerprint: prepared.fingerprint}),
        });
        if (applied && kind === "gallery" && item?.homepageBanner)
          await clearOldBanners(store, fetchPage, updatePage);
        if (applied) await store.delete("publishing-errors/" + page.id);
        return Response.json(
          {
            applied,
            published: applied && Boolean(item),
            slug: item?.slug,
            page_id: page.id,
          },
          { headers: privateHeaders },
        );
      }
      throw Error("Notion record changed while publishing. Retry publishing.");
    } catch (error) {
      if (error instanceof ContentValidationError)
        return recordValidationFailure(store, page, kind, error);
      throw error;
    }
  };
}
const publisher = createPublisher();
export default function publish(request, context) {
  if (!isProduction(context))
    return new Response("Forbidden", { status: 403, headers: privateHeaders });
  return publisher(request, context);
}
export const config = { path: "/publish", method: "POST" };

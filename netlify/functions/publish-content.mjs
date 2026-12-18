import {
  feedbackOnly,
  feedbackPatch,
  issueNotice,
  publicationURL,
} from "../../publication-feedback.mjs";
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
async function clearOldBanners(store, fetchPage, updatePage, prepare) {
  const snapshot = await store.get(PUBLISHED_KEY, { type: "json" });
  for (const record of Object.values(snapshot.records)) {
    if (record.kind !== "gallery" || !record.clearBanner) continue;
    const row = await fetchPage(record.id);
    if (
      row.parent?.data_source_id !== sources.gallery ||
      row.archived ||
      row.in_trash ||
      row.properties.Status?.status?.name !== "Published" ||
      !row.properties["Homepage Banner"]?.checkbox
    )
      continue;
    // A feedback PATCH also advances Notion's last_edited_time. Allow it only
    // if this is still the same content, including the original banner flag.
    if (row.last_edited_time !== record.revision) {
      if (
        !record.fingerprint ||
        (await prepare(row, store))?.fingerprint !== record.fingerprint
      )
        continue;
      if (
        (await fetchPage(record.id)).last_edited_time !== row.last_edited_time
      )
        continue;
    }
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
  return async function publishContent(request, context, changedProperties) {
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
    const id = payload?.data?.id || payload?.page_id;
    if (typeof id !== "string" || !/^[a-f0-9-]{32,36}$/i.test(id))
      return new Response("Missing page ID", {
        status: 400,
        headers: privateHeaders,
      });
    let page;
    try {
      page = await fetchPage(id);
    } catch (error) {
      // No trustworthy target exists yet. Leave a private correlation point.
      console.error(
        JSON.stringify({ event: "publication_read_failed", page_id: id }),
      );
      throw error;
    }
    const kind = Object.keys(sources).find(
      (key) => sources[key] === page.parent?.data_source_id,
    );
    if (!kind)
      return new Response("Page is outside Off Route tables", {
        status: 403,
        headers: privateHeaders,
      });
    const reply = (data) => Response.json(data, { headers: privateHeaders });
    if (feedbackOnly(page, changedProperties)) return reply({ ignored: true });

    // Never expose a generic write endpoint. Both authorized entry points
    // derive the table and result fields from the current Notion page.
    const belongs = (row) =>
      row.parent?.data_source_id === sources[kind] && row.id === page.id;
    async function report(state, info) {
      const patch = feedbackPatch(page, state, info);
      if (!Object.keys(patch).length) return;
      const latest = await fetchPage(id);
      if (belongs(latest) && latest.last_edited_time === page.last_edited_time)
        await updatePage(id, patch);
    }
    let store,
      stage = "Open publication store",
      committed = false;
    try {
      store = await openStore(context);
      for (let attempt = 0; attempt < 5; attempt++) {
        if (page.parent?.data_source_id !== sources[kind])
          return reply({ ignored: true });
        const published =
          !page.archived &&
          !page.in_trash &&
          page.properties.Status?.status?.name === "Published";
        stage = "Read published catalog";
        const previous = (await store.get(PUBLISHED_KEY, { type: "json" }))
          ?.records?.[page.id];
        if (previous?.revision > page.last_edited_time)
          return reply({ applied: false, stale: true });
        if (published) {
          stage = "Validate properties and reserve defaults";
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
            stage = "Write generated properties";
            await updatePage(id, properties);
            page = await fetchPage(id);
            continue;
          }
        }
        stage = "Read page body and compare content";
        const prepared = published ? await prepare(page, store) : null;
        const same =
          previous &&
          (published
            ? Boolean(
                previous.item &&
                prepared &&
                previous.fingerprint === prepared.fingerprint,
              )
            : !previous.item);
        if (same) {
          committed = true;
          if (kind === "gallery" && previous.item?.homepageBanner) {
            stage = "Clear previous homepage banner";
            await clearOldBanners(store, fetchPage, updatePage, prepare);
          }
          // Repair a lost acknowledgement without changing the original publish time.
          stage = "Confirm unchanged publication";
          await report(published ? "Live" : "Draft", {
            at: previous.publishedAt,
            url: publicationURL(kind, previous.item),
          });
          if (page.properties["Publication Status"]?.select?.name === "Issue")
            await store.delete("publishing-errors/" + page.id);
          return reply({ applied: false, unchanged: true });
        }
        const revision = page.last_edited_time;
        if (
          published &&
          page.properties["Publication Status"]?.select?.name !== "Syncing"
        ) {
          stage = "Report progress";
          await updatePage(id, feedbackPatch(page, "Syncing"));
          // A user can change fields during our PATCH. Never assume a new
          // Notion edit timestamp means we can publish an earlier snapshot.
          const latest = await fetchPage(id);
          if (!belongs(latest)) return reply({ ignored: true });
          if (
            latest.archived ||
            latest.in_trash ||
            latest.properties.Status?.status?.name !== "Published" ||
            (prepared &&
              (await prepare(latest, store))?.fingerprint !==
                prepared.fingerprint) ||
            (!prepared && latest.last_edited_time !== revision)
          ) {
            page = latest;
            continue;
          }
          page = latest;
        }
        stage = "Build public content and process media";
        const item = published ? await load(page, store, prepared) : null;
        stage = "Check for newer edits";
        const latest = await fetchPage(id);
        if (!belongs(latest)) return reply({ ignored: true });
        if (latest.last_edited_time !== page.last_edited_time) {
          page = latest;
          continue;
        }
        stage = "Commit catalog";
        const at = new Date().toISOString();
        const applied = await publishRecord(store, {
          kind,
          id: page.id,
          revision,
          item,
          ...(published && { publishedAt: at }),
          ...(prepared && { fingerprint: prepared.fingerprint }),
        });
        if (!applied) return reply({ applied: false, stale: true });
        committed = true;
        if (kind === "gallery" && item?.homepageBanner) {
          stage = "Clear previous homepage banner";
          await clearOldBanners(store, fetchPage, updatePage, prepare);
        }
        stage = "Clear earlier error and confirm publication";
        await store.delete("publishing-errors/" + page.id);
        await report(published ? "Live" : "Draft", {
          at,
          url: publicationURL(kind, item),
        });
        return reply({
          applied: true,
          published: Boolean(item),
          slug: item?.slug,
          page_id: page.id,
        });
      }
      throw Error("Notion record changed while publishing. Retry publishing.");
    } catch (error) {
      const notice = issueNotice(error, { page, kind, stage, committed });
      try {
        await report("Issue", { notice });
      } catch {
        console.error(
          JSON.stringify({
            event: "publication_feedback_failed",
            page_id: page.id,
            stage,
          }),
        );
        // If Notion itself is unreachable, fail delivery so it can retry.
        throw error;
      }
      if (!committed && error instanceof ContentValidationError)
        return recordValidationFailure(store, page, kind, error);
      console.error(
        JSON.stringify({
          event: "publication_failed",
          page_id: page.id,
          stage,
          committed,
        }),
      );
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

import { PUBLISHED_KEY } from "./published-content.mjs";

const sameID = (a, b) => typeof a === "string" && typeof b === "string" &&
  a.replaceAll("-", "").toLowerCase() === b.replaceAll("-", "").toLowerCase();

// Cover Media is independent of Gallery placement. Never download a referenced
// row's raw uploads: only reuse media already validated by the publisher.
export async function resolveCoverMedia(row, store, { fetchPage, sourceID }) {
  const relation = row.properties?.["Cover Media"];
  if (!store || relation?.has_more || relation?.relation?.length !== 1) return null;
  const id = relation.relation[0].id;
  if (!/^[a-f0-9]{32}$|^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || "")) return null;
  try {
    const page = await fetchPage(id);
    if (!sameID(page.id, id) || !sameID(page.parent?.data_source_id, sourceID) ||
        page.archived || page.in_trash || page.properties?.Status?.status?.name !== "Published") return null;
    const snapshot = await store.get(PUBLISHED_KEY, { type: "json" });
    const entry = snapshot?.version === 1 && Object.values(snapshot.records || {}).find(record => sameID(record.id, id));
    const item = entry?.kind === "gallery" && entry.item;
    if (!item || !sameID(item.id, id) || item.video ||
        !/^\/content-images\/[a-f0-9]{24}\.(?:webp|jpg|png|gif|avif)$/.test(item.image || "") ||
        !Number.isFinite(item.imageWidth) || !Number.isFinite(item.imageHeight) ||
        !(item.imageWidth > 0) || !(item.imageHeight > 0)) return null;
    if (!await store.get("media/" + item.image.split("/").pop(), { type: "arrayBuffer" })) return null;
    return { image: item.image, imageWidth: item.imageWidth, imageHeight: item.imageHeight };
  } catch {
    // Missing permission, deleted rows, unavailable catalog/media or API errors
    // must leave the content's legacy cover available during staged migration.
    return null;
  }
}

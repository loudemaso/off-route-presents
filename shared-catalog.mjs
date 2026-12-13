export const SITE_ORIGIN = "https://www.offroutepresents.com";
export const CONTENT_ORIGIN = "https://off-route-presents.netlify.app";
export const CATALOG_URL = CONTENT_ORIGIN + "/api/published-content";

const common = ["id", "slug", "name", "summary", "alt", "body", "image", "imageWidth", "imageHeight"];
const fields = {
  artists: [...common, "genre", "home", "links"],
  events: [...common, "start", "doors", "venue", "area", "city", "state", "age", "price", "ticket", "ticketStatus", "featured", "lineup"],
  posts: [...common, "date", "category", "byline", "events", "artists"],
  gallery: [...common, "video", "caption", "credit", "order", "created", "hideFromGallery", "events", "artists", "posts"],
};

// Only rendered public fields leave the publishing service. Never serialize the
// underlying snapshot, reservations, fingerprints, errors or verification data.
export function publicCatalog(content) {
  const result = {};
  for (const [kind, keys] of Object.entries(fields)) {
    result[kind] = (content[kind] || []).filter(item => kind !== "gallery" || item.galleryVisible !== false).map((item) => {
      const row = Object.fromEntries(keys.filter((key) => Object.hasOwn(item, key)).map((key) => [key, structuredClone(item[key])]));
      if (row.image?.startsWith("/") && !row.image.startsWith("//"))
        row.image = new URL(row.image, CONTENT_ORIGIN).href;
      // Body HTML was prepared by the publisher; retain preview page links but
      // serve all embedded image derivatives from the public media origin.
      if (typeof row.body === "string") row.body = row.body.replaceAll('"/.netlify/images?', '"' + CONTENT_ORIGIN + '/.netlify/images?').replaceAll(', /.netlify/images?', ', ' + CONTENT_ORIGIN + '/.netlify/images?');
      return row;
    });
  }
  return { version: 1, content: result };
}

export async function fetchPublishedCatalog(fetcher = fetch) {
  // Fixed server-side destination. No preview cookies, secrets or caller URLs
  // are forwarded, and no content is persisted in the preview deployment.
  const response = await fetcher(CATALOG_URL, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Published catalog unavailable: HTTP " + response.status);
  const catalog = await response.json();
  if (catalog.version !== 1 || !catalog.content || Object.keys(fields).some((kind) => !Array.isArray(catalog.content[kind])))
    throw Error("Unsupported published catalog response.");
  return catalog.content;
}

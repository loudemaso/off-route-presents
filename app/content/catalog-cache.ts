import { createHash } from "node:crypto";
import type { Catalog, Kind, Item, Media } from "../catalog";
import {
  eventOrder,
  eventPast,
  postOrder,
  compareArtists,
  homepagePhoto,
} from "../../catalog-rules.mjs";
type Page = Kind | "gallery" | "home" | "sitemap";
const kinds = ["events", "artists", "posts"] as const;
function empty(): Catalog {
  return { events: [], posts: [], artists: [], gallery: [] };
}
function index(c: Catalog) {
  const bySlug = new Map<string, Item>();
  for (const kind of kinds)
    for (const row of c[kind]) bySlug.set(kind + "/" + row.slug, row);
  const media = new Map<string, Media[]>();
  for (const m of c.gallery)
    for (const k of kinds)
      for (const id of new Set(m[k] ?? [])) {
        const key = k + "/" + id;
        if (!media.has(key)) media.set(key, []);
        media.get(key)!.push(m);
      }
  function query(page: Page, slug?: string, now = new Date()) {
    const result = empty();
    if (page === "sitemap") return { ...c, gallery: [] };
    if (page === "artists" && !slug) return { ...result, artists: c.artists };
    if (page === "posts" && !slug) return { ...result, posts: c.posts };
    const artists = new Set<string>(),
      events = new Set<string>(),
      posts = new Set<string>();
    if (page === "home") {
      const hero = homepagePhoto(c);
      if (hero.id) result.gallery = [hero];
      for (const a of c.artists.toSorted(compareArtists).slice(0, 3))
        artists.add(a.id);
      for (const e of c.events
        .filter((e) => !eventPast(e, now))
        .sort(eventOrder)
        .slice(0, 3))
        events.add(e.id);
      result.posts = c.posts.toSorted(postOrder).slice(0, 1);
    } else if (page === "gallery") {
      result.gallery = c.gallery.filter((x) => !x.hideFromGallery);
    } else if (slug) {
      const item = bySlug.get(page + "/" + slug);
      if (!item) return result;
      result.gallery = media.get(page + "/" + item.id) ?? [];
      if (page === "artists") {
        artists.add(item.id);
        for (const show of c.events)
          if (show.lineup.includes(item.id)) events.add(show.id);
      }
      if (page === "events") events.add(item.id);
      if (page === "posts") {
        const post = c.posts.find((p) => p.id === item.id)!;
        posts.add(post.id);
        post.events.forEach((id) => events.add(id));
        post.artists.forEach((id) => artists.add(id));
      } else
        for (const post of c.posts)
          if (post[page].includes(item.id)) posts.add(post.id);
    } else if (page === "events") for (const e of c.events) events.add(e.id);
    // Only rendered shows need a lineup. Gallery references need their link targets.
    for (const e of c.events)
      if (events.has(e.id)) e.lineup.forEach((id) => artists.add(id));
    if (page !== "home") {
      for (const m of result.gallery) {
        m.events?.forEach((id) => events.add(id));
        m.artists?.forEach((id) => artists.add(id));
        m.posts?.forEach((id) => posts.add(id));
      }
      result.posts = c.posts.filter((p) => posts.has(p.id));
    }
    result.events = c.events.filter((e) => events.has(e.id));
    result.artists = c.artists.filter((a) => artists.has(a.id));
    return result;
  }
  return query;
}
// Only public data may enter this per-process cache. Coalesce concurrent refreshes,
// expire on failure, and recalculate the home selection against the venue clock.
export function publishedReader(
  load: () => Promise<Catalog>,
  clock = Date.now,
  ttl = 30000,
) {
  let expires = 0,
    pending: Promise<void> | undefined;
  let version = "";
  let select: ReturnType<typeof index>;
  const pages = new Map<string, Catalog>();
  async function refresh() {
    const snapshot = await load();
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(snapshot))
      .digest("hex");
    if (fingerprint === version) {
      expires = clock() + ttl;
      return;
    }
    const next = index(snapshot);
    for (const [key, old] of pages) {
      const [page, slug] = key.split("/");
      if (JSON.stringify(next(page as Page, slug)) !== JSON.stringify(old))
        pages.delete(key);
    }
    version = fingerprint;
    select = next;
    expires = clock() + ttl;
  }
  return async (page: Page, slug?: string) => {
    if (clock() >= expires)
      await (pending ??= refresh()
        .catch((error) => {
          if (!version || clock() > expires + 120000) throw error;
          console.warn("Published content refresh deferred");
        })
        .finally(() => {
          pending = undefined;
        }));
    if (page === "home") return select(page, undefined, new Date(clock()));
    const key = page + (slug ? "/" + slug : "");
    let data = pages.get(key);
    if (!data) {
      data = select(page, slug);
      if (!slug || Object.values(data).some((rows) => rows.length)) {
        if (pages.size >= 64) pages.delete(pages.keys().next().value!);
        pages.set(key, data);
      }
    }
    return data;
  };
}

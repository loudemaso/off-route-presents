import { imageTag } from "./images.mjs";
export function videoEmbed(source) {
  let url;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  let id;
  if (["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)) {
    id =
      url.hostname === "youtu.be"
        ? url.pathname.slice(1)
        : url.searchParams.get("v") || url.pathname.split("/")[2];
    if (/^[\w-]{11}$/.test(id || ""))
      return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (
    ["vimeo.com", "www.vimeo.com"].includes(url.hostname) &&
    /^\/\d+$/.test(url.pathname)
  )
    return "https://player.vimeo.com/video" + url.pathname;
  return null;
}
export function galleryItems(content, kind, id) {
  return (content.gallery || [])
    .filter((item) => !kind || (item[kind] || []).includes(id))
    .toSorted(
      (a, b) =>
        (a.order ?? Infinity) - (b.order ?? Infinity) ||
        (b.created || "").localeCompare(a.created || "") ||
        a.id.localeCompare(b.id),
    );
}
export function galleryGrid(items) {
  return `<div class="gallery-grid">${items.map((item) => `<figure><button class="gallery-open" data-image="${item.image || ""}" data-video="${item.video || ""}" aria-label="Open ${item.name}">${item.image ? imageTag(item) : '<span class="video-poster">Play video</span>'}${item.video && item.image ? '<span class="play-label">Play video</span>' : ""}</button><figcaption>${item.caption || ""}${item.credit ? `<small>${item.credit}</small>` : ""}</figcaption></figure>`).join("")}</div>`;
}
export function gallerySection(content, kind, item) {
  const items = galleryItems(content, kind, item.id);
  if (!items.length) return "";
  return `<section class="paper block"><div class="wrap"><div class="section-head"><h2>Gallery</h2><a class="rule-link" href="/gallery/?${kind}=${encodeURIComponent(item.id)}">View full gallery (${items.length})</a></div>${galleryGrid(items.slice(0, 3))}</div></section>`;
}

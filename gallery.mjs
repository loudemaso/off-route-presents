import { imageTag } from "./images.mjs";
export { videoEmbed } from "./video.mjs";
export function galleryItems(content, kind, id) {
  return (content.gallery || [])
    .filter((item) => item.galleryVisible !== false && (!kind || (item[kind] || []).includes(id)))
    .toSorted(
      (a, b) =>
        (a.order ?? Infinity) - (b.order ?? Infinity) ||
        (b.created || "").localeCompare(a.created || "") ||
        a.id.localeCompare(b.id),
    );
}
export function galleryGrid(items) {
  return `<div class="gallery-grid">${items.map((item) => `<figure><button class="gallery-open" data-image="${item.image || ""}" data-video="${item.video || ""}" aria-label="Open ${item.name}">${item.image ? imageTag({ ...item, alt: item.name }) : '<span class="video-poster">Play video</span>'}${item.video && item.image ? '<span class="play-label">Play video</span>' : ""}</button><figcaption>${item.name || ""}${item.credit ? `<small>${item.credit}</small>` : ""}</figcaption></figure>`).join("")}</div>`;
}
export function gallerySection(content, kind, item) {
  const items = galleryItems(content, kind, item.id);
  if (!items.length) return "";
  const more = items.slice(3);
  return `<section class="paper block"><div class="wrap"><div class="section-head"><h2>Gallery</h2></div>${galleryGrid(items.slice(0, 3))}${more.length ? `<details class="gallery-more"><summary>Show ${more.length} more photos and videos</summary>${galleryGrid(more)}</details>` : ""}</div></section>`;
}

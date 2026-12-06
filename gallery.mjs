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
// Published names are already escaped by the serializer. Normalize its basic
// entities before escaping so both catalog text and plain fixture text stay safe.
const linkTitle = value => String(value).replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
  ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[key])
  .replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
export function relatedMedia(item, content) {
  return [["events", "Events"], ["posts", "Posts"], ["artists", "Artists"]].map(([kind, label]) => {
    const ids = new Set(item[kind] || []);
    const destinations = (content?.[kind] || []).filter(row => ids.has(row.id) &&
      typeof row.name === "string" && row.name.trim() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug || ""));
    if (!destinations.length) return "";
    return '<section><h3>' + label + '</h3><ul>' + destinations.map(row =>
      '<li><a href="/' + kind + '/' + row.slug + '/">' + linkTitle(row.name) + '</a></li>').join("") + '</ul></section>';
  }).join("");
}
export function galleryGrid(items, { archive = false, content } = {}) {
  let eagerImages = 0;
  return '<div class="' + (archive ? "gallery-collage" : "gallery-grid") + '">' + items.map((item, index) => {
    // Limit eager loading to two actual images within the first three tiles.
    // Posterless videos never pull distant images into the first-load budget.
    const eager = Boolean(archive && index < 3 && item.image && eagerImages < 2);
    const highPriority = eager && eagerImages === 0;
    if (eager) eagerImages++;
    const ratio = Number.isFinite(item.imageWidth) && Number.isFinite(item.imageHeight) && item.imageWidth > 0 && item.imageHeight > 0
      ? item.imageWidth / item.imageHeight : item.video ? 16 / 9 : 1;
    const related = relatedMedia(item, content);
    return '<figure' + (archive ? ' style="--gallery-ratio:' + ratio.toFixed(4) + '"' : "") + '><button class="gallery-open" data-image="' + (item.image || "") + '" data-video="' + (item.video || "") + '" data-credit="' + (item.credit || "") + '" aria-label="Open ' + item.name + '">' +
      (item.image ? imageTag({ ...item, alt: item.name }, archive ? { eager, highPriority, sizes: "(max-width:540px) 89vw, (max-width:850px) 60vw, 800px", widths: [400, 800, 1280] } : {}) : '<span class="video-poster">Play video</span>') +
      (item.video && item.image ? '<span class="play-label">Play video</span>' : "") + '</button>' +
      (related ? '<template class="gallery-related-template">' + related + '</template>' : "") +
      (archive ? "" : '<figcaption>' + (item.name || "") + (item.credit ? '<small>' + item.credit + '</small>' : "") + '</figcaption>') + '</figure>';
  }).join("") + '</div>';
}
export function gallerySection(content, kind, item) {
  const items = galleryItems(content, kind, item.id);
  if (!items.length) return "";
  const more = items.slice(3);
  return `<section class="paper block"><div class="wrap"><div class="section-head"><h2>Gallery</h2></div>${galleryGrid(items.slice(0, 3), { content })}${more.length ? `<details class="gallery-more"><summary>Show ${more.length} more photos and videos</summary>${galleryGrid(more, { content })}</details>` : ""}</div></section>`;
}

export function galleryItems(content, kind, id) {
  return (content.gallery || [])
    .filter((item) => kind ? (item[kind] || []).includes(id) : item.hideFromGallery !== true)
    .toSorted(
      (a, b) =>
        (a.order ?? Infinity) - (b.order ?? Infinity) ||
        (b.created || "").localeCompare(a.created || "") ||
        a.id.localeCompare(b.id),
    );
}

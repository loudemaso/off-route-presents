import { Editable } from "./site-field";
import { galleryItems } from "../gallery.mjs";
import { type Catalog, type Media, type Kind, detail, slugOK } from "./catalog";
import Viewer from "./viewer";
export default function Gallery({
  c,
  kind,
  id,
}: {
  c: Catalog;
  kind?: Kind;
  id?: string;
}) {
  const items: Media[] = galleryItems(c, kind, id);
  if (kind && !items.length) return null;
  const tiles = items.map(
    ({ name, image, video, credit, imageWidth, imageHeight, ...media }) => {
      const related = (["events", "posts", "artists"] as const).flatMap((k) => {
        const links = c[k]
          .filter(
            (x) =>
              media[k]?.includes(x.id) && x.name.trim() && slugOK.test(x.slug),
          )
          .map((x) => ({ name: x.name, href: detail(k, x) }));
        return links.length ? [{ label: k, links }] : [];
      });
      return {
        id: media.id,
        name,
        image,
        video,
        credit,
        imageWidth,
        imageHeight,
        related,
      };
    },
  );
  return (
    <section className="paper block">
      <div className="wrap">
        {kind && (
          <div className="section-head">
            <Editable as="h2" field="gallery.section.title" />
          </div>
        )}
        {tiles.length ? (
          <Viewer tiles={tiles} archive={!kind} />
        ) : (
          <Editable as="p" field="gallery.list.empty" />
        )}
      </div>
    </section>
  );
}

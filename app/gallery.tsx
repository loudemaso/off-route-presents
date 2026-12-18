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
          .map((x) => ({ name: x.name, href: detail(k, x), id: x.id }));
        return links.length
          ? [{ label: k[0].toUpperCase() + k.slice(1), links }]
          : [];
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
            <h2>Gallery</h2>
          </div>
        )}
        {tiles.length ? (
          <Viewer tiles={tiles} archive={!kind} />
        ) : (
          <p>Photos coming soon.</p>
        )}
      </div>
    </section>
  );
}

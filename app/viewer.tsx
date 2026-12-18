"use client";
import { type CSSProperties, useRef, useState } from "react";
import type { Media } from "./catalog";
import { Photo } from "./ui";
import { Text } from "./editor";
type Tile = Pick<
  Media,
  "id" | "name" | "image" | "imageHeight" | "imageWidth" | "credit" | "video"
> & {
  related: {
    label: string;
    links: { name: string; id: string; href: string }[];
  }[];
};
export default function Viewer({
  tiles,
  archive,
}: {
  tiles: Tile[];
  archive: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null),
    [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    next = useRef<HTMLButtonElement>(null);
  const current = index === null ? null : tiles[index];
  function show(i: number) {
    const d = dialog.current!;
    if (d.querySelector("aside")?.contains(document.activeElement))
      next.current?.focus();
    setFailed(false);
    setIndex((i + tiles.length) % tiles.length);
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  const eager = archive
    ? tiles
        .slice(0, 3)
        .filter((t) => t.image)
        .slice(0, 2)
    : [];
  return (
    <>
      <div className="gallery-collage">
        {tiles.map((t, i) => {
          const ratio =
            t.imageWidth && t.imageHeight
              ? t.imageWidth / t.imageHeight
              : t.video
                ? 16 / 9
                : 1;
          return (
            <figure
              key={t.id}
              style={{ "--gallery-ratio": ratio.toFixed(4) } as CSSProperties}
            >
              <button
                type="button"
                className="gallery-open"
                aria-label={"Open " + t.name}
                onClick={() => show(i)}
              >
                {t.image ? (
                  <Photo
                    item={t}
                    eager={eager.includes(t)}
                    priority={t === eager[0]}
                    sizes="(max-width:540px) 89vw, (max-width:850px) 60vw, 800px"
                    widths={[400, 800, 1280]}
                  />
                ) : (
                  <span className="video-poster">Play video</span>
                )}
                {t.video && t.image && (
                  <span className="play-label">Play video</span>
                )}
              </button>
            </figure>
          );
        })}
      </div>
      <dialog
        ref={dialog}
        className={
          "gallery-viewer" + (current?.related.length ? " has-related" : "")
        }
        aria-label="Gallery viewer"
        onClose={(e) => {
          if (!e.currentTarget.open) setIndex(null);
        }}
        onKeyDown={(e) => {
          if (
            index === null ||
            tiles.length < 2 ||
            !["ArrowLeft", "ArrowRight"].includes(e.key)
          )
            return;
          e.preventDefault();
          show(index + (e.key === "ArrowRight" ? 1 : -1));
        }}
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            e.currentTarget.close();
        }}
      >
        <div className="gallery-toolbar">
          <button
            type="button"
            hidden={tiles.length < 2}
            aria-label="Previous item"
            onClick={() => show(index! - 1)}
          >
            ←
          </button>
          <span role="status" className="gallery-count">
            {index !== null && index + 1 + " / " + tiles.length}
          </span>
          <button
            type="button"
            ref={next}
            hidden={tiles.length < 2}
            aria-label="Next item"
            onClick={() => show(index! + 1)}
          >
            →
          </button>
          <button
            type="button"
            className="gallery-close"
            aria-label="Close gallery"
            onClick={() => dialog.current?.close()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {current && (
          <div className="gallery-viewer-layout">
            <div className="gallery-visual">
              <div className="gallery-stage">
                {current.video ? (
                  <iframe
                    key={current.id}
                    title={current.name}
                    allow="fullscreen"
                    allowFullScreen
                    src={current.video}
                  />
                ) : failed ? (
                  "This photo couldn’t load. Please try again."
                ) : (
                  <img
                    key={current.id}
                    src={current.image}
                    alt={current.name}
                    onError={() => setFailed(true)}
                  />
                )}
              </div>
              <p className="gallery-caption" aria-live="polite">
                {current.name}
              </p>
              <p className="gallery-credit" hidden={!current.credit}>
                {current.credit}
              </p>
            </div>
            <aside
              className="gallery-related"
              aria-label="Related media"
              hidden={!current.related.length}
            >
              <h2>Related</h2>
              <div className="gallery-related-links">
                {current.related.map((group) => (
                  <section key={group.label}>
                    <h3>{group.label}</h3>
                    <ul>
                      {group.links.map((link) => (
                        <li key={link.href}>
                          <a href={link.href}>
                            <Text
                              name={`name:${link.id}`}
                              original={link.name}
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </aside>
          </div>
        )}
      </dialog>
    </>
  );
}

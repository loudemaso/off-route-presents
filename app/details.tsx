import { Fragment, type ReactNode } from "react";
import {
  type Catalog,
  type Show,
  type Artist,
  type Post,
  type Item,
  past,
  time,
  eventOrder,
  postOrder,
  ticket,
} from "./catalog";
import {
  EventCard,
  ArtistCard,
  PostCard,
  DateTag,
  locationOf,
  lineup,
  Ticket,
  PostMeta,
} from "./cards";
import { Anchor, Photo, email, external } from "./ui";
import { Field } from "./editor";
import Gallery from "./gallery";
function Prose({ item }: { item: Item }) {
  // The published Notion body is already validated and serialized by the publisher.
  const html = (item.body || "").replace(
    /<a\b[^>]*?\shref="([^"]*)"[^>]*>/gi,
    (tag, href) =>
      external(href) && !tag.includes(" target=")
        ? tag.slice(0, -1) + ' target="_blank" rel="noopener">'
        : tag,
  );
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
function Related({
  label,
  grid,
  children,
}: {
  label: string;
  grid: string;
  children: ReactNode[];
}) {
  if (!children.length) return null;
  return (
    <section className="paper block related-content">
      <div className="wrap">
        <h2>Related {label}</h2>
        <div className={grid}>{children}</div>
      </div>
    </section>
  );
}
function RelatedPosts({ posts }: { posts: Post[] }) {
  return (
    <Related label="posts" grid="stories">
      {posts.sort(postOrder).map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </Related>
  );
}
function RelatedEvents({ events, c }: { events: Show[]; c: Catalog }) {
  return (
    <Related label="events" grid="show-grid">
      {events.sort(eventOrder).map((show) => (
        <EventCard key={show.id} show={show} c={c} />
      ))}
    </Related>
  );
}
function EventDetail({ show, c }: { show: Show; c: Catalog }) {
  const artists = lineup(c, show);
  const facts: [string, ReactNode][] = [
    ["Venue", locationOf(show)],
    ["Doors", show.doors && time(show.doors)],
    ["Music", show.start?.length > 10 && time(show.start) + " Mountain Time"],
    ["Age", show.age],
    ["Price", show.price],
    ["Lineup", !!artists.length && artists],
    ["Tickets", !past(show) && show.ticketStatus],
  ];
  return (
    <>
      <section className="paper block">
        <div className={"wrap event-layout" + (show.image ? "" : " no-cover")}>
          {show.image && (
            <div className="full-flyer">
              <Photo item={show} eager sizes="(max-width:700px) 85vw, 600px" />
            </div>
          )}
          <div>
            {show.start && (
              <h2>
                <DateTag value={show.start} />
              </h2>
            )}
            <dl className="facts">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </Fragment>
                ))}
            </dl>
            {(past(show) || ticket(show)) && (
              <p className="ticket-action">
                {past(show) ? (
                  <a className="rule-link" href="/events/">
                    Upcoming shows
                  </a>
                ) : (
                  <Ticket show={show} />
                )}
              </p>
            )}
            <Prose item={show} />
          </div>
        </div>
      </section>
      <RelatedPosts posts={c.posts.filter((p) => p.events.includes(show.id))} />
    </>
  );
}
function ArtistDetail({ a, c }: { a: Artist; c: Catalog }) {
  return (
    <>
      <section className="artists">
        <div className={"wrap duo" + (a.image ? "" : " no-cover")}>
          {a.image && (
            <div className="portrait">
              <Photo item={a} eager sizes="(max-width:700px) 89vw, 640px" />
            </div>
          )}
          <div>
            <Prose item={a} />
            <p>
              {a.links.map(([k, url]) => (
                <Fragment key={k}>
                  <Anchor className="rule-link" href={url}>
                    {k}
                  </Anchor>{" "}
                </Fragment>
              ))}
              <a className="rule-link" href={"mailto:" + email}>
                Booking
              </a>
            </p>
          </div>
        </div>
      </section>
      <RelatedEvents
        c={c}
        events={c.events.filter((e) => e.lineup.includes(a.id))}
      />
      <RelatedPosts posts={c.posts.filter((p) => p.artists.includes(a.id))} />
    </>
  );
}
function PostDetail({ p, c }: { p: Post; c: Catalog }) {
  return (
    <>
      <article className="paper block">
        <div className="wrap article">
          <p className="meta">
            <PostMeta post={p} />
            {p.byline && " · " + p.byline}
          </p>
          <Photo item={p} eager sizes="(max-width:740px) 89vw, 740px" />
          <Prose item={p} />
          <a className="rule-link" href="/posts/">
            Back to posts
          </a>
        </div>
      </article>
      <RelatedEvents
        c={c}
        events={c.events.filter((e) => p.events.includes(e.id))}
      />
      <Related label="artists" grid="people-grid">
        {c.artists
          .filter((a) => p.artists.includes(a.id))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((a) => (
            <ArtistCard key={a.id} a={a} />
          ))}
      </Related>
    </>
  );
}
export default function Detail({
  kind,
  item,
  c,
}: {
  c: Catalog;
} & (
  | { kind: "artists"; item: Artist }
  | { kind: "posts"; item: Post }
  | { kind: "events"; item: Show }
)) {
  return (
    <>
      <section className="intro">
        <div className="wrap">
          <a className="back" href={"/" + kind + "/"}>
            All {kind}
          </a>
          <Field name={`name:${item.id}`} original={item.name} />
          {kind === "artists" && (item.genre || item.home) ? (
            <p>{[item.genre, item.home].filter(Boolean).join(" · ")}</p>
          ) : null}
          {kind === "posts" && item.summary ? (
            <Field name={`summary:${item.id}`} as="p" original={item.summary} />
          ) : null}
        </div>
      </section>
      {kind === "events" ? (
        <EventDetail show={item} c={c} />
      ) : kind === "artists" ? (
        <ArtistDetail a={item} c={c} />
      ) : (
        <PostDetail p={item} c={c} />
      )}
      <Gallery c={c} kind={kind} id={item.id} />
    </>
  );
}

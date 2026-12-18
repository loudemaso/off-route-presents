import { Editable } from "./site-field";
import type { Key } from "./fields";
import { eventTime } from "../catalog-rules.mjs";
import { Fragment, type ReactNode } from "react";
import {
  type Catalog,
  type Show,
  type Artist,
  type Post,
  type Item,
  past,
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
import { Anchor, Photo, external } from "./ui";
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
  label: "artists" | "events" | "posts";
  grid: string;
  children: ReactNode[];
}) {
  if (!children.length) return null;
  return (
    <section className="paper block related-content">
      <div className="wrap">
        <Editable as="h2" field={`related.section.${label}`} />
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
  const facts: [Key, ReactNode][] = [
    ["events.facts.venue", locationOf(show)],
    ["events.facts.doors", show.doors && eventTime(show, show.doors)],
    ["events.facts.music", eventTime(show)],
    ["events.facts.age", show.age],
    ["events.facts.price", show.price],
    ["events.facts.lineup", !!artists.length && artists],
    ["events.facts.tickets", !past(show) && show.ticketStatus],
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
                <DateTag value={show.start} show={show} />
              </h2>
            )}
            <dl className="facts">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>
                      <Editable field={k} />
                    </dt>
                    <dd>{v}</dd>
                  </Fragment>
                ))}
            </dl>
            {(past(show) || ticket(show)) && (
              <p className="ticket-action">
                {past(show) ? (
                  <Editable
                    className="rule-link"
                    field="events.detail.upcoming"
                  />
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
              <Editable className="rule-link" field="artists.detail.booking" />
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
          <Editable className="rule-link" field="posts.detail.return" />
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
          <Editable className="back" field={`${kind}.detail.back`} />
          <h1>{item.name}</h1>
          {kind === "artists" && (item.genre || item.home) ? (
            <p>{[item.genre, item.home].filter(Boolean).join(" · ")}</p>
          ) : null}
          {kind === "posts" && item.summary ? <p>{item.summary}</p> : null}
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

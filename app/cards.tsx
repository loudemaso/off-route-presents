import { Fragment } from "react";
import {
  type Item,
  type Show,
  type Catalog,
  type Post,
  type Artist,
  type Kind,
  detail,
  date,
  dayFormat,
  past,
  time,
  ticket,
} from "./catalog";
import { Photo, Anchor } from "./ui";
import { Text } from "./editor";
function ItemLink({ item, kind }: { item: Item; kind: Kind }) {
  return (
    <a href={detail(kind, item)}>
      <Text name={`name:${item.id}`} original={item.name} />
    </a>
  );
}
export function DateTag({
  value,
  bill = false,
}: {
  value: string;
  bill?: boolean;
}) {
  if (!value) return null;
  const d = date(value),
    [year, , day] = dayFormat.format(d).split("-");
  const local = (opts: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString("en-US", { timeZone: "America/Denver", ...opts });
  return (
    <time dateTime={d.toISOString()}>
      {bill ? (
        <>
          <span>
            {local({ weekday: "short" })}, {local({ month: "short" })}
          </span>{" "}
          <strong>{day}</strong> <span>{year}</span>
        </>
      ) : (
        local({ dateStyle: "full" })
      )}
    </time>
  );
}
export const locationOf = (e: Show) =>
  [e.venue, e.area, [e.city, e.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
export function lineup(c: Catalog, e: Show) {
  return e.lineup
    .map((id) => c.artists.find((a) => a.id === id))
    .filter((a): a is Artist => !!a)
    .map((a, i) => (
      <Fragment key={a.id}>
        {i > 0 && " · "}
        <ItemLink kind="artists" item={a} />
      </Fragment>
    ));
}
export function Ticket({ show }: { show: Show }) {
  return (
    <Anchor className="button" href={show.ticket}>
      {ticket(show)}
    </Anchor>
  );
}
export function EventCard({
  show,
  c,
  compact = false,
}: {
  show: Show;
  c: Catalog;
  compact?: boolean;
}) {
  const href = detail("events", show),
    artists = lineup(c, show),
    status = !past(show) && show.ticketStatus;
  const details = [
    locationOf(show),
    show.start?.length > 10 && time(show.start),
    compact && status,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <article className={"show-tile" + (show.image ? "" : " no-cover")}>
      {show.image && (
        <a className="flyer-link" href={href}>
          <Photo item={show} sizes="(max-width:700px) 30vw, 144px" />
        </a>
      )}
      <DateTag value={show.start} bill />
      <div className="show-copy">
        <h3>
          <ItemLink kind="events" item={show} />
        </h3>
        {!!artists.length && <p className="bill">{artists}</p>}
        {details && <p>{details}</p>}
      </div>
      <div className="show-action">
        {status && !compact && <strong>{status}</strong>}
        {ticket(show) ? (
          <Ticket show={show} />
        ) : (
          <a className="rule-link" href={href}>
            Show details
          </a>
        )}
      </div>
    </article>
  );
}
export function ArtistCard({
  a,
  heading: H = "h3",
}: {
  a: Artist;
  heading?: "h2" | "h3";
}) {
  return (
    <article className={"person" + (a.image ? "" : " no-cover")}>
      {a.image && (
        <a href={detail("artists", a)}>
          <Photo item={a} sizes="(max-width:700px) 90vw, 44vw" />
        </a>
      )}
      <div>
        <H>
          <ItemLink kind="artists" item={a} />
        </H>
        {a.genre && <p className="meta">{a.genre}</p>}
        {a.summary && (
          <p className="bio">
            <Text name={`summary:${a.id}`} original={a.summary} />
          </p>
        )}
      </div>
    </article>
  );
}
export function PostMeta({ post }: { post: Post }) {
  const category =
    post.category?.toLowerCase() === "field notes" ? "" : post.category;
  return (
    <>
      {category}
      {category && post.date && " · "}
      <DateTag value={post.date} />
    </>
  );
}
export function PostCard({
  post,
  heading: H = "h3",
}: {
  post: Post;
  heading?: "h2" | "h3";
}) {
  const href = detail("posts", post);
  return (
    <article className={"story-card" + (post.image ? "" : " no-cover")}>
      {post.image && (
        <a className="frame" href={href}>
          <Photo item={post} sizes="(max-width:700px) 90vw, 50vw" />
        </a>
      )}
      <div>
        <p className="meta">
          <PostMeta post={post} />
        </p>
        <H>
          <ItemLink kind="posts" item={post} />
        </H>
        {post.summary && (
          <p>
            <Text name={`summary:${post.id}`} original={post.summary} />
          </p>
        )}
        <a className="rule-link" href={href}>
          Read the story
        </a>
      </div>
    </article>
  );
}

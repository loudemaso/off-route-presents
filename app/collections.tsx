import { type Catalog, roster, past, eventOrder, postOrder } from "./catalog";
import { ArtistCard, PostCard, EventCard } from "./cards";
import { Field } from "./editor";
export function Events({ c }: { c: Catalog }) {
  const upcoming = c.events.filter((e) => !past(e)).sort(eventOrder),
    archive = c.events
      .filter((e) => past(e))
      .sort(eventOrder)
      .reverse();
  return (
    <>
      <section
        className="paper block schedule"
        aria-labelledby="upcoming-events"
      >
        <div className="wrap">
          <Field
            name="upcoming"
            original="Upcoming Events"
            as="h2"
            id="upcoming-events"
          />
          <div className="show-grid">
            {upcoming.length ? (
              upcoming.map((show) => (
                <EventCard key={show.id} show={show} c={c} compact />
              ))
            ) : (
              <p>New dates coming soon.</p>
            )}
          </div>
        </div>
      </section>
      <section className="paper block archive" aria-labelledby="past-events">
        <div className="wrap">
          <Field name="past" original="Past Events" as="h2" id="past-events" />
          {archive.length ? (
            <div className="show-grid">
              {archive.map((show) => (
                <EventCard key={show.id} show={show} c={c} />
              ))}
            </div>
          ) : (
            <p>
              After each show, you’ll find its lineup, artwork and any photos or
              recaps here.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
export function Artists({ c }: { c: Catalog }) {
  return (
    <section className="artists">
      <div className="wrap people-grid">
        {c.artists.length ? (
          roster(c).map((a) => <ArtistCard key={a.id} a={a} heading="h2" />)
        ) : (
          <p>
            Roster coming soon.{" "}
            <a className="rule-link" href="/contact/">
              Contact Brie
            </a>
          </p>
        )}
      </div>
    </section>
  );
}
export function Posts({ c }: { c: Catalog }) {
  return (
    <section className="paper block">
      <div className="wrap stories">
        {c.posts.length ? (
          c.posts
            .toSorted(postOrder)
            .map((post) => <PostCard key={post.id} post={post} heading="h2" />)
        ) : (
          <p>Posts coming soon.</p>
        )}
      </div>
    </section>
  );
}

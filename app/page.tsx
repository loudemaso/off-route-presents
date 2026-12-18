import {
  catalog,
  banner,
  meta,
  roster,
  eventOrder,
  postOrder,
  past,
} from "./catalog";
import { Photo } from "./ui";
import { Editable } from "./editor";
import { Collaborators, Portrait } from "./home-content";
import { ArtistCard, EventCard, PostCard } from "./cards";
import Newsletter from "./newsletter";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return meta("/", "", undefined, banner(await catalog()).image);
}
function SectionHead({ name: key }: { name: "events" | "artists" | "posts" }) {
  return (
    <div className="section-head">
      <Editable field={`homepage.${key}.title`} as="h2" />
      <Editable field={`homepage.${key}.more`} className="rule-link" />
    </div>
  );
}
export default async function Page() {
  const c = await catalog();
  const upcoming = c.events
    .filter((e) => !past(e))
    .sort(eventOrder)
    .slice(0, 3);
  const latest = c.posts.toSorted(postOrder)[0];
  return (
    <main id="main">
      <section className="hero">
        <Photo
          className="crowd"
          item={banner(c)}
          eager
          widths={[768, 1280, 1920]}
          sizes="(max-width: 700px) 180vw, 100vw"
        />
        <div className="wash" />
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <Editable field="homepage.hero.logo" />
            <h1>
              <Editable field="homepage.hero.title" />{" "}
              <Editable as="em" field="homepage.hero.accent" />
            </h1>
            <Editable as="p" field="homepage.hero.description" />
          </div>
        </div>
      </section>
      <section className="paper" aria-labelledby="about-title">
        <div className="wrap brand-story">
          <Editable field="homepage.about.title" as="h2" id="about-title" />
          <Editable field="homepage.about.body" as="div" />
        </div>
      </section>
      <section className="paper shows">
        <div className="wrap">
          <SectionHead name="events" />
          <div className="show-grid">
            {upcoming.length ? (
              upcoming.map((show) => (
                <EventCard key={show.id} c={c} show={show} compact />
              ))
            ) : (
              <p>New dates coming soon.</p>
            )}
          </div>
        </div>
      </section>
      <section className="paper newsletter" aria-labelledby="newsletter-title">
        <div className="wrap newsletter-inner">
          <div>
            <Editable
              field="homepage.newsletter.title"
              as="h2"
              id="newsletter-title"
            />
            <Editable field="homepage.newsletter.description" as="p" />
          </div>
          <Newsletter />
        </div>
      </section>
      {!!c.artists.length && (
        <section className="artists">
          <div className="wrap">
            <SectionHead name="artists" />
            <div className="people-grid">
              {roster(c)
                .slice(0, 3)
                .map((a) => (
                  <ArtistCard key={a.id} a={a} />
                ))}
            </div>
          </div>
        </section>
      )}
      {latest && (
        <section className="paper block home-posts">
          <div className="wrap">
            <SectionHead name="posts" />
            <PostCard post={latest} />
          </div>
        </section>
      )}
      <section className="founder wrap" aria-labelledby="founder-title">
        <Editable field="homepage.founder.title" as="h2" id="founder-title" />
        <Portrait />
        <Editable field="homepage.founder.body" as="div" />
      </section>
      <section
        className="paper block collective"
        aria-labelledby="collective-title"
      >
        <div className="wrap">
          <Editable
            field="homepage.collective.title"
            as="h2"
            id="collective-title"
          />
          <Editable field="homepage.collective.body" as="div" />
          <Collaborators />
        </div>
      </section>
    </main>
  );
}

import { contentService } from "./content/service";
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
import { Editable } from "./site-field";
import { Collaborators, Portrait } from "./home-content";
import { ArtistCard, EventCard, PostCard } from "./cards";
import Newsletter from "./newsletter";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return meta("/", "", undefined, banner(await catalog("home")).image);
}
function SectionHead({ name: key }: { name: "events" | "artists" | "posts" }) {
  const group = contentService.component(`homepage.${key}`);
  return (
    <div className="section-head" data-component={group.id}>
      <Editable field={group.keys.title} as="h2" />
      <Editable field={group.keys.more} className="rule-link" />
    </div>
  );
}
export default async function Page() {
  const c = await catalog("home");
  const hero = contentService.component("homepage.hero").keys;
  const about = contentService.component("homepage.about").keys;
  const newsletter = contentService.component("homepage.newsletter").keys;
  const founder = contentService.component("homepage.founder").keys;
  const collective = contentService.component("homepage.collective").keys;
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
            <Editable field={hero.logo} />
            <h1>
              <Editable field={hero.title} />{" "}
              <Editable as="em" field={hero.accent} />
            </h1>
            <Editable as="p" field={hero.description} />
          </div>
        </div>
      </section>
      <section className="paper" aria-labelledby="about-title">
        <div className="wrap brand-story">
          <Editable field={about.title} as="h2" id="about-title" />
          <Editable field={about.body} as="div" />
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
            <Editable field={newsletter.title} as="h2" id="newsletter-title" />
            <Editable field={newsletter.description} as="p" />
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
        <Editable field={founder.title} as="h2" id="founder-title" />
        <Portrait />
        <Editable field={founder.body} as="div" />
      </section>
      <section
        className="paper block collective"
        aria-labelledby="collective-title"
      >
        <div className="wrap">
          <Editable field={collective.title} as="h2" id="collective-title" />
          <Editable field={collective.body} as="div" />
          <Collaborators />
        </div>
      </section>
    </main>
  );
}

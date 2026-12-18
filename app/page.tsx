import {
  catalog,
  banner,
  photos,
  meta,
  roster,
  eventOrder,
  postOrder,
  past,
} from "./catalog";
import Editor, { Field, Hero } from "./editor";
import { Collaborators, Portrait, homeCopy } from "./home-content";
import { ArtistCard, EventCard, PostCard } from "./cards";
import Newsletter from "./newsletter";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return meta("/", "", undefined, banner(await catalog()));
}
function SectionHead({ name }: { name: "Events" | "Artists" | "Posts" }) {
  const key = name.toLowerCase() as "events" | "artists" | "posts";
  return (
    <div className="section-head">
      <Field name={key} original={name} as="h2" />
      <a className="rule-link" href={"/" + key + "/"}>
        All {key}
      </a>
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
    <Editor initial={{ ...homeCopy, banner: banner(c) }} photos={photos(c)}>
      <Hero />
      <section className="paper" aria-labelledby="about-title">
        <div className="wrap brand-story">
          <Field name="heading" as="h2" id="about-title" />
          <Field name="about" as="div" />
        </div>
      </section>
      <section className="paper shows">
        <div className="wrap">
          <SectionHead name="Events" />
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
            <Field name="signup" as="h2" id="newsletter-title" />
            <Field name="news" as="p" />
          </div>
          <Newsletter />
        </div>
      </section>
      {!!c.artists.length && (
        <section className="artists">
          <div className="wrap">
            <SectionHead name="Artists" />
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
            <SectionHead name="Posts" />
            <PostCard post={latest} />
          </div>
        </section>
      )}
      <section className="founder wrap" aria-labelledby="founder-title">
        <Field name="founder" as="h2" id="founder-title" />
        <Portrait />
        <Field name="bio" as="div" />
      </section>
      <section
        className="paper block collective"
        aria-labelledby="collective-title"
      >
        <div className="wrap">
          <Field name="collective" as="h2" id="collective-title" />
          <Field name="intro" as="div" />
          <Collaborators />
        </div>
      </section>
    </Editor>
  );
}

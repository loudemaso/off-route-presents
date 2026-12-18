import Script from "next/script";
import {
  fetchPublishedCatalog,
  CONTENT_ORIGIN,
  SITE_ORIGIN,
} from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";
import Homepage from "./homepage";
import type { Photo } from "./fields";
export const dynamic = "force-dynamic";

// Only the existing server renderer supplies trusted, read-only sections.
// Never pass privileged content, HTML from an editor, or live form handlers here.
function between(source: string, start: string, end: string) {
  const pos = source.indexOf(start),
    stop = source.indexOf(end, pos + start.length);
  if (pos < 0 || stop < 0) throw Error("Homepage template changed: " + start);
  return source.slice(pos + start.length, stop);
}
const links = (html: string) =>
  html
    .replace(
      /href="\/(?!")/g,
      'target="_blank" rel="noopener noreferrer" href="' + SITE_ORIGIN + "/",
    )
    .replaceAll(
      '"/.netlify/images?',
      '"' + CONTENT_ORIGIN + "/.netlify/images?",
    )
    .replaceAll(
      ", /.netlify/images?",
      ", " + CONTENT_ORIGIN + "/.netlify/images?",
    );
type Item = {
  id: string;
  homepageBanner?: boolean;
  image?: string;
  alt?: string;
  name: string;
  video?: string;
};
export default async function Page() {
  const catalog = await fetchPublishedCatalog().catch(() => null);
  if (!catalog)
    return (
      <main className="wrap block">
        <h1>Live content unavailable</h1>
        <p>
          We couldn’t load the published catalog. <a href="/">Try again</a>
        </p>
      </main>
    );
  const html = renderPage("/", catalog, "lab", new Date())!;
  const hero = between(html, '<div class="hero-copy">', "</section>");
  const about = between(html, '<div class="wrap brand-story">', "</section>");
  const founder = between(html, '<section class="founder wrap"', "</section>");
  const collective = between(
    html,
    '<section class="paper block collective"',
    "</section>",
  );
  const signup = between(html, '<div class="wrap newsletter-inner">', "<form");
  const gallery: Item[] = catalog.gallery
    .filter((p: Item) => !p.video && p.image)
    .sort((a: Item, b: Item) => a.id.localeCompare(b.id));
  const choices: Item[] = [
    ...gallery,
    ...catalog.artists,
    ...catalog.events,
    ...catalog.posts,
  ];
  const photos: Photo[] = Array.from(
    new Map(
      choices
        .filter((p) => p.image?.startsWith(CONTENT_ORIGIN + "/content-images/"))
        .map((p) => [p.image!, { url: p.image!, alt: p.alt || p.name }]),
    ).values(),
  );
  const initial = {
    banner:
      gallery.find((p) => p.homepageBanner)?.image ||
      CONTENT_ORIGIN + "/Resources/Placeholders/forest-dance-floor.webp",
    tagline: between(hero, "<h1>", "<em>").trim(),
    accent: between(hero, "<em>", "</em>"),
    sub: between(hero, "<p>", "</p>").replaceAll("&amp;", "&"),
    heading: between(about, 'id="about-title">', "</h2>"),
    about: "<p>" + between(about, "<p>", "</p>") + "</p>",
    signup: between(signup, 'id="newsletter-title">', "</h2>"),
    news: between(signup, "<p>", "</p>"),
    founder: between(founder, 'id="founder-title">', "</h2>"),
    bio: between(founder, "<div>", "</div>").trim(),
    collective: between(collective, 'id="collective-title">', "</h2>"),
    intro: "<p>" + between(collective, "<p>", "</p>") + "</p>",
  };
  const sections = {
    shows: links(
      '<section class="paper shows">' +
        between(html, '<section class="paper shows">', "</section>") +
        "</section>",
    ),
    features: links(
      between(
        html.slice(html.indexOf('<section class="paper newsletter"')),
        "</section>",
        '<section class="founder wrap"',
      ),
    ),
    portrait: between(founder, '<figure class="instant-print">', "</figure>"),
    people:
      between(
        collective,
        '<div class="collaborators">',
        "</article>\n  </div>",
      ) + "</article>",
  };
  return (
    <>
      <div
        style={{ display: "contents" }}
        dangerouslySetInnerHTML={{
          __html: links(between(html, "<body>", "<script")),
        }}
      />
      <Homepage initial={initial} photos={photos} sections={sections} />
      <footer
        dangerouslySetInnerHTML={{
          __html: links(between(html, "<footer>", "</footer>")),
        }}
      />
      <Script src="/menu.js" strategy="afterInteractive" />
    </>
  );
}

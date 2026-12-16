import { cardPath } from "./share-card.mjs";
import { SITE_ORIGIN, CONTENT_ORIGIN } from "./shared-catalog.mjs";
import { galleryItems, galleryGrid, gallerySection } from "./gallery.mjs";
import { imageTag } from "./images.mjs";

const wordmark = "/Resources/Brand/off-route-white-wordmark.png";
const stage = "/Resources/Placeholders/forest-dance-floor.webp";
const email = "brie@offroutepresents.com";
const instagram = (variant = "icon") =>
  `<a class="instagram" href="https://www.instagram.com/offroutepresents/" aria-label="${variant === "contact" ? "Or send us a DM on Instagram @offroutepresents" : "Off Route Presents on Instagram"}">
    ${variant === "contact" ? "<span>Or send us a DM</span>" : ""}
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.5"/>
      <circle cx="18" cy="6" r="1.3" fill="currentColor" stroke="none"/>
    </svg>${variant === "icon" ? "" : "@offroutepresents"}</a>`;

const collective = `<section class="paper block collective" aria-labelledby="collective-title"><div class="wrap">
  <h2 id="collective-title">The Off Route Collective</h2>
  <p>Meet the independent creatives who help shape Off Route’s identity and bring our vision to life through design, technology, and live music production.</p>
  <div class="collaborators">
    <article>
      <figure>
        <img src="/Resources/Brand/megan-hamilton-live.jpg" width="1024" height="682" alt="Megan Hamilton performing behind the decks with one arm raised" loading="lazy" decoding="async">
        <figcaption>Photo by Brittany Teuber</figcaption>
      </figure>
      <h3>Megan Hamilton</h3><strong>Graphic Design &amp; Creative Branding</strong>
      <p>Megan helps shape Off Route’s visual identity through branding, show artwork and artist merchandise.</p>
      <div><a href="mailto:igloostudiosllc@gmail.com">Email Megan</a><a href="https://www.instagram.com/meganfknhamilton/">Instagram</a></div>
    </article>
    <article>
      <img src="/Resources/Brand/lou-demaso.webp" width="800" height="800" alt="Lou DeMaso" loading="lazy" decoding="async">
      <h3>Lou DeMaso</h3><strong>Website Design &amp; Development</strong>
      <p>Lou designed and developed the Off Route Presents website and also works in live music photography.</p>
      <div><a href="mailto:loudemaso@gmail.com">Email Lou</a><a href="https://louisdemaso.com/home/">Website</a></div>
    </article>
    <article>
      <img src="/Resources/Brand/jacob-butler.jpg" width="638" height="359" alt="Jacob Butler" loading="lazy" decoding="async">
      <h3>Jacob Butler</h3><strong>Lighting, Visuals &amp; Live Production</strong>
      <p>Beyond his work as Butl3r, Jacob brings live music experiences to life through lighting design, VJ performances and livestream production.</p>
      <div><a href="mailto:tubularld@gmail.com">Email Tubular LD</a><a href="mailto:ktdacharitystream@gmail.com">Email Keep The Dream Alive</a>
        <a href="https://butl3rmusic.com/">Website</a><a href="https://www.instagram.com/th3.butl3r/">Instagram</a></div>
    </article>
  </div>
</div></section>`;

const newsletterPath = "/newsletter-received.html";
function newsletterForm(registration = false) {
  return `<form class="newsletter-form" name="off-route-updates" method="POST" action="${newsletterPath}"${registration ? ' data-netlify="true" netlify-honeypot="bot-field" hidden' : ' data-newsletter-signup'}>
    <input type="hidden" name="form-name" value="off-route-updates">
    <p hidden><label>Leave this field blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
    <div class="newsletter-fields"><label for="newsletter-email">Email address</label>
    <div class="newsletter-controls"><input id="newsletter-email" name="email" type="email" autocomplete="email" required><button class="button" type="submit">Sign up</button></div></div>
    ${registration ? "" : '<p class="newsletter-status" role="status"><span class="newsletter-check" aria-hidden="true" hidden>✓</span><span data-newsletter-message></span></p>'}
  </form>`;
}
export function newsletterReceipt(version) {
  return layout(newsletterPath, "Thanks for signing up",
    heading("Thanks for signing up", 'You’re on the list for Off Route updates. <a href="/">Back to home</a>') + newsletterForm(true),
    version);
}

const navigation = ["Events", "Artists", "Posts", "Gallery", "Merch", "Contact"];
const pageURL = (name) => "/" + name.toLowerCase() + "/";
const logo = () =>
  imageTag(
    { image: wordmark, alt: "Off Route Presents" },
    {
      className: "logo",
      widths: [100, 200, 300],
      sizes: "(max-width: 760px) 80px, 100px",
      width: 2048,
      height: 1713,
      eager: false,
    },
  );
const button = (label, href) => `<a class="button" href="${href}">${label}</a>`;
const nav = (current) =>
  navigation
    .map(
      (name) =>
        `<a href="${pageURL(name)}" ${current.startsWith(pageURL(name)) ? 'aria-current="page"' : ""}>${name}</a>`,
    )
    .join("");
const descriptions = {
  "/": "Independent artist management, booking & live events in Denver, Colorado. Find upcoming shows, explore the roster and browse photos from Off Route Presents.",
  "/events/":
    "Find upcoming Off Route shows, venues, lineups and ticket links, or revisit past dates.",
  "/artists/":
    "Meet the artists on the Off Route Presents roster, hear their music and get in touch about booking.",
  "/posts/":
    "Read show announcements, artist stories and notes from behind the booth.",
  "/gallery/":
    "Browse show photos, video and poster art from Off Route Presents.",
  "/merch/": "Off Route Presents merch is coming soon.",
  "/contact/":
    "Contact Brie at Off Route Presents about booking, shows and artist management.",
};

function metadata(path, title, item) {
  if (!Object.hasOwn(descriptions, path) && !item)
    return '<meta name="robots" content="noindex">';
  const section = "/" + path.split("/")[1] + "/";
  const description =
    item?.summary || descriptions[path] || descriptions[section];
  const url = SITE_ORIGIN + path;
  const image = item?.image || stage;
  const cover = image.startsWith("/") ? SITE_ORIGIN + image : image;
  return `<meta name="description" content="${description}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="${item && path.startsWith("/posts/") ? "article" : "website"}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${cover}">
    ${path === "/" ? `<meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Off Route Presents logo over the homepage photo">
    <meta name="twitter:image" content="${cover}">
    <meta name="twitter:image:alt" content="Off Route Presents logo over the homepage photo">` : ""}
    <meta name="twitter:card" content="summary_large_image">`;
}

const siteHost = new URL(SITE_ORIGIN).hostname;
const netlifyHost = new URL(CONTENT_ORIGIN).hostname;
const internalHosts = new Set([siteHost, siteHost.replace(/^www\./, ""), netlifyHost]);

// Templates and the Notion publisher emit double-quoted hrefs. Apply the rule
// at render time so previously published rich text works without republishing.
function externalLinks(html) {
  return html.replace(/<a\b[^>]*?\shref="([^"]*)"[^>]*>/gi, (tag, href) => {
    if (!/^(?:https?:)?\/\//i.test(href)) return tag;
    const url = URL.parse(href, SITE_ORIGIN);
    if (!url || internalHosts.has(url.hostname) || url.hostname.endsWith("--" + netlifyHost)) return tag;
    return tag.slice(0, -1) + ' target="_blank" rel="noopener">';
  });
}

export function layout(path, title, content, cssVersion, item) {
  const pageTitle =
    title === "Home" && path === "/"
      ? "Off Route Presents"
      : title + " | Off Route Presents";
  return externalLinks(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#10241c">
  ${[16, 32, 64].map(size => `<link rel="icon" type="image/png" sizes="${size}x${size}" href="/off-route-${size}.png">`).join("")}
  <title>${pageTitle}</title>${metadata(path, pageTitle, item)}
  <link rel="preload" href="/Resources/Type/figtree.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/Resources/Type/shrikhand.ttf" as="font" type="font/ttf" crossorigin><link rel="stylesheet" href="/styles.css?v=${cssVersion}"></head>
  <body><a class="skip" href="#main">Skip to content</a><header class="masthead"><div id="account-banner" class="account-banner" hidden><div class="wrap account-bar"><span id="account-identity"></span><button id="account-logout" type="button">Log out</button><span id="account-status" role="status" aria-live="polite"></span></div></div><nav class="wrap bar" aria-label="Main">
    ${instagram()}
    <a href="/"${path === "/" ? ' aria-current="page"' : ""}>Home</a>
    <button class="menu-toggle" type="button" aria-label="Navigation menu" aria-expanded="false" aria-controls="header-links"><span aria-hidden="true"></span></button>
    <div class="header-links" id="header-links">${nav(path)}</div>
  </nav></header><script type="module" src="/account-banner.js"></script><script src="/menu.js" defer></script>${content.includes("data-newsletter-signup") ? '<script src="/newsletter.js" defer></script>' : ""}${content.includes('class="gallery-open"') ? '<script src="/gallery.js" defer></script>' : ""}
  <main id="main">${content}</main><footer><div class="wrap foot">${logo()}<p>Follow the music.<br>Find your people.</p><div class="foot-contact">
    <div><strong>Contact Off Route</strong><a href="mailto:${email}">${email}</a></div>
    <div><strong>Follow Off Route</strong>${instagram("footer")}</div>
  </div></div></footer></body></html>`);
}
export function sitemap(content) {
  const paths = Object.keys(descriptions);
  for (const kind of ["artists", "posts", "events"]) {
    for (const item of content[kind]) {
      if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug || ""))
        paths.push(detail(kind, item));
    }
  }
  const urls = paths.map(
    (path) => `<url><loc>${SITE_ORIGIN}${path}</loc></url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`;
}

export function errorPage(status, version) {
  const missing = status === 404;
  return layout(
    "",
    missing ? "Page not found" : "Site temporarily unavailable",
    `<section class="intro"><div class="wrap"><h1>${missing ? "Lost the trail?" : "We’ll be back soon"}</h1>
    <p>${missing ? "We couldn’t find that page. Check the address or head back to the shows." : "We can’t load the site right now. Please try again shortly."}</p>
    ${missing ? button("Explore events", "/events/") : button("Contact Off Route", "/contact/")}</div></section>`,
    version,
  );
}
const heading = (title, summary, back) =>
  `<section class="intro"><div class="wrap">${back ? `<a class="back" href="/${back}/">All ${back}</a>` : ""}<h1>${title}</h1>${summary ? `<p>${summary}</p>` : ""}</div></section>`;
const detail = (kind, item) => "/" + kind + "/" + item.slug + "/";
const dateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  dateStyle: "full",
});
const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  timeStyle: "short",
});
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Denver",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const asDate = (value) =>
  new Date(value.length === 10 ? value + "T12:00:00-07:00" : value);

const dateTag = (value) =>
  value
    ? '<time datetime="' +
      asDate(value).toISOString() +
      '">' +
      dateFormat.format(asDate(value)) +
      "</time>"
    : "";
const photoTag = (item, options) =>
  imageTag(item.alt ? item : { ...item, alt: item.name }, options);
const shortMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  month: "short",
});
const weekday = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  weekday: "short",
});
function billDate(value) {
  if (!value) return "";
  const date = asDate(value);
  const [year, , day] = dayFormat.format(date).split("-");
  return `<time datetime="${date.toISOString()}"><span>${weekday.format(date)}, ${shortMonth.format(date)}</span> <strong>${day}</strong> <span>${year}</span></time>`;
}
const sectionHead = (label) =>
  `<div class="section-head"><h2>${label}</h2><a class="rule-link" href="${pageURL(label)}">All ${label.toLowerCase()}</a></div>`;

const location = (show) =>
  [show.venue, show.area, [show.city, show.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
const linkItem = (kind, item) =>
  '<a href="' + detail(kind, item) + '">' + item.name + "</a>";
const postMeta = (post) => {
  const category =
    post.category?.toLowerCase() === "field notes" ? "" : post.category;
  return [category, dateTag(post.date)].filter(Boolean).join(" · ");
};
const related = (label, grid, html) => {
  if (!html) return "";
  return `<section class="paper block related-content"><div class="wrap"><h2>${label}</h2><div class="${grid}">${html}</div></div></section>`;
};
const contactPage = () => [
  "About and contact",
  `${heading("Get in touch", `Questions or ideas? Email Brie at <a class="contact-email" href="mailto:${email}">${email}</a><br>${instagram("contact")}`)}`,
];

export function parseRoute(path) {
  const normalized = path.endsWith("/") ? path : path + "/";
  if (["/", "/contact/", "/merch/", "/gallery/"].includes(normalized))
    return { path: normalized };
  const match =
    /^\/(events|artists|posts)(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/$/.exec(
      normalized,
    );
  return match ? { path: normalized, kind: match[1], slug: match[2] } : null;
}

// Older published snapshots omit order entirely. Keep their initial Notion
// priorities until each is next synced. Explicit null always means unranked.
const legacyArtistOrder = new Map([
  ["manic-focus", 10],
  ["lucid-vision", 20],
  ["buttonz", 30],
  ["butl3r", 40],
  ["doses", 50],
  ["acorns", 60],
]);
function artistOrder(artist) {
  const value = Object.hasOwn(artist, "order") ? artist.order : legacyArtistOrder.get(artist.slug);
  return value ?? Infinity;
}

function homepagePhoto(content) {
  // Hide from Gallery only controls the archive. Stable fallback for older feeds.
  return (content.gallery || [])
    .filter(item => item.homepageBanner && item.image && !item.video)
    .sort((a, b) => a.id.localeCompare(b.id))[0] ??
    { image: stage, alt: "A crowd under amber lights at an outdoor electronic show" };
}

export function renderPage(path, content, cssVersion, now = new Date()) {
  const route = parseRoute(path);
  if (!route) return null;
  path = route.path;
  if (path === "/contact/") return layout(path, ...contactPage(), cssVersion);
  if (path === "/merch/") return layout(path, "Merch",
    heading("Merch") +
      '<section class="paper block"><div class="wrap"><p>Off Route and artist merch coming soon.</p></div></section>', cssVersion);
  if (path === "/gallery/") {
    const items = galleryItems(content);
    return layout(
      path,
      "Gallery",
      heading("Gallery") +
        `<section class="paper block"><div class="wrap">${items.length ? galleryGrid(items, { archive: true, content }) : "<p>Photos coming soon.</p>"}</div></section>`,
      cssVersion,
    );
  }
  const { artists, events, posts } = content;
  const item = route.slug
    ? content[route.kind].find((item) => item.slug === route.slug)
    : null;
  if (route.slug && !item) return null;
  const today = dayFormat.format(now);
  const eventOrder = (a, b) =>
    (a.start ? 0 : 1) - (b.start ? 0 : 1) ||
    (a.start && b.start ? asDate(a.start) - asDate(b.start) : 0) ||
    a.name.localeCompare(b.name);
  const postOrder = (a, b) =>
    asDate(b.date) - asDate(a.date) || a.slug.localeCompare(b.slug);
  const isPast = (show) =>
    show.start && dayFormat.format(asDate(show.start)) < today;
  const upcoming = () => events.filter((e) => !isPast(e)).sort(eventOrder);
  const past = () => events.filter(isPast).sort(eventOrder).reverse();
  const lineup = (show) =>
    show.lineup
      .map((id) => artists.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => linkItem("artists", a))
      .join(" · ");
  function ticketLink(show) {
    if (!show.ticket || isPast(show)) return "";
    switch (show.ticketStatus?.trim().toLowerCase()) {
      case "sold out":
      case "cancelled":
      case "canceled":
      case "postponed":
        return "";
      case "coming soon":
      case "free":
        return button("Event information", show.ticket);
      default:
        return button("Get tickets", show.ticket);
    }
  }
  function showCard(show, level = 3, statusInDetails = false) {
    const href = detail("events", show);
    const artists = lineup(show);
    const venue = location(show);
    const time =
      show.start?.length > 10 ? timeFormat.format(asDate(show.start)) : "";
    const ticketAction = ticketLink(show);
    const status = !isPast(show) && show.ticketStatus;
    const details = [venue, time, statusInDetails ? status : ""].filter(Boolean);
    return `<article class="show-tile${show.image ? "" : " no-cover"}">
      ${show.image ? `<a class="flyer-link" href="${href}">${photoTag(show, { sizes: "(max-width:700px) 30vw, 144px" })}</a>` : ""}
      ${billDate(show.start)}
      <div class="show-copy">
        <h${level}>${linkItem("events", show)}</h${level}>
        ${artists ? `<p class="bill">${artists}</p>` : ""}
        ${details.length ? `<p>${details.join(" · ")}</p>` : ""}
      </div>
      <div class="show-action">${status && !statusInDetails ? `<strong>${status}</strong>` : ""}
        ${ticketAction || `<a class="rule-link" href="${href}">Show details</a>`}
      </div>
    </article>`;
  }
  function artistCard(a, level = 3) {
    return `<article class="person${a.image ? "" : " no-cover"}">
      ${a.image ? `<a href="${detail("artists", a)}">${photoTag(a, { sizes: "(max-width:700px) 90vw, 44vw" })}</a>` : ""}
      <div><h${level}>${linkItem("artists", a)}</h${level}>
      ${a.genre ? `<p class="meta">${a.genre}</p>` : ""}
      ${a.summary ? `<p class="bio">${a.summary}</p>` : ""}</div>
    </article>`;
  }
  function postCard(p, level = 3) {
    return `<article class="story-card${p.image ? "" : " no-cover"}">
      ${p.image ? `<a class="frame" href="${detail("posts", p)}">${photoTag(p, { sizes: "(max-width:700px) 90vw, 50vw" })}</a>` : ""}
      <div><p class="meta">${postMeta(p)}</p>
      <h${level}>${linkItem("posts", p)}</h${level}>
      ${p.summary ? `<p>${p.summary}</p>` : ""}
      <a class="rule-link" href="${detail("posts", p)}">Read the story</a></div></article>`;
  }
  const roster = () => artists.toSorted((a, b) =>
    artistOrder(a) - artistOrder(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  );
  const cards = (items, render, level = 3) =>
    items.map((item) => render(item, level)).join("");
  const newDates = "<p>New dates coming soon.</p>";
  const banner = path === "/" ? homepagePhoto(content) : null;
  const pages = {
    "/": () => [
      "Home",
      `<section class="hero">
      ${photoTag(banner, { className: "crowd", eager: true, widths: [768, 1280, 1920], sizes: "(max-width: 700px) 180vw, 100vw" })}
      <div class="wash"></div>
      <div class="wrap hero-inner"><div class="hero-copy">${imageTag({image: wordmark, alt: "Off Route Presents"}, {
        className: "hero-logo", eager: true, widths: [320, 640, 960], sizes: "(max-width: 700px) 65vw, 380px", width: 2048, height: 1713
      })}
      <h1>Follow the music. <em>Find your people.</em></h1>
      <p>Independent artist management, booking &amp; live events in Denver, Colorado.</p>
      </div></div></section>
      <section class="paper" aria-labelledby="about-title"><div class="wrap brand-story">
        <h2 id="about-title">About Off Route</h2>
        <p>Off Route Presents is a newly launched Denver-based independent artist management, booking and live events company built around a simple idea: introducing good people to good people. We're focused on creating opportunities for artists, breaking down barriers in the music industry, and building a community where people can collaborate, learn from one another and lift each other up. We believe music discovery, meaningful connections, and the confidence to pursue your passion go hand in hand.</p>
      </div></section>
      <section class="paper shows"><div class="wrap">${sectionHead("Events")}<div class="show-grid">${cards(upcoming().slice(0, 3), (show, level) => showCard(show, level, true)) || newDates}</div></div></section>
      <section class="paper newsletter" aria-labelledby="newsletter-title"><div class="wrap newsletter-inner">
        <div><h2 id="newsletter-title">Sign up for updates</h2><p>Newsletter coming soon. Get updates on shows, artists, and what’s happening in Denver’s music scene.</p></div>
        ${newsletterForm()}
      </div></section>
      ${artists.length ? `<section class="artists"><div class="wrap">${sectionHead("Artists")}<div class="people-grid">${cards(roster().slice(0, 3), artistCard)}</div></div></section>` : ""}
      ${posts.length ? `<section class="paper block home-posts"><div class="wrap">${sectionHead("Posts")}${postCard(posts.toSorted(postOrder)[0])}</div></section>` : ""}
      <section class="founder wrap" aria-labelledby="founder-title">
        <h2 id="founder-title">Meet the Founder</h2>
        <figure class="instant-print">
          <span class="print-window"><img src="/Resources/Brand/brie-founder-portrait.jpg" width="473" height="606" alt="Brie, founder of Off Route Presents" loading="lazy" decoding="async"></span>
          <figcaption>
            <svg viewBox="0 0 125 48" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <g stroke-width="3.3">
                <path d="M15 10Q13 22 9 37M5 15C10 5 39 0 36 11C35 16 20 22 14 23C44 15 37 32 19 37C11 40 4 40 5 36"/>
                <path d="M39 36L44 19Q42 25 42 29Q50 15 57 19M61 21C59 28 54 39 64 34L71 30C85 26 86 16 78 19C72 21 65 36 75 36Q83 36 91 28"/>
                <path d="M64 11l1-2M16 45Q49 39 86 41" stroke-width="2.6"/>
                <path d="M107 34C105 28 93 18 100 15Q105 12 108 21C116 5 128 13 107 34Z" stroke-width="2.5"/>
              </g>
            </svg>
          </figcaption>
        </figure>
        <div>
          <p>Hi, I'm Brie, the founder of Off Route Presents. I'm an artist manager, booking agent, and event producer based in Denver. I've always loved connecting people, and music has been one of the most meaningful ways I've found to do that.</p>
          <p>I started Off Route because I believe talented artists deserve opportunities to be heard, and that music has the power to bring people together in ways that go far beyond the dance floor. My goal is to open doors for artists, instill confidence in their abilities and create spaces where we can collaborate, learn from one another and lift each other up. I want people to discover new music, feel supported in pursuing their passions, and find their people along the way.</p>
        </div>
      </section>
      ${collective}`,
    ],
    "/events/": () => {
      const archive = past();
      return [
        "Events",
        `${heading("Events")}
        <section class="paper block schedule" aria-labelledby="upcoming-events"><div class="wrap">
          <h2 id="upcoming-events">Upcoming Events</h2>
          <div class="show-grid">${cards(upcoming(), (show, level) => showCard(show, level, true)) || newDates}</div>
        </div></section>
        <section class="paper block archive" aria-labelledby="past-events"><div class="wrap">
          <h2 id="past-events">Past Events</h2>
          ${archive.length ? `<div class="show-grid">${cards(archive, showCard)}</div>` : "<p>After each show, you’ll find its lineup, artwork and any photos or recaps here.</p>"}
        </div></section>`,
      ];
    },
    "/artists/": () => [
      "Artists",
      `${heading("Artists")}<section class="artists"><div class="wrap people-grid">${cards(roster(), artistCard, 2) || '<p>Roster coming soon. <a class="rule-link" href="/contact/">Contact Brie</a></p>'}</div></section>`,
    ],
    "/posts/": () => [
      "Posts",
      `${heading("Posts")}<section class="paper block"><div class="wrap stories">${cards(posts.toSorted(postOrder), postCard, 2) || '<p>Posts coming soon.</p>'}</div></section>`,
    ],
  };
  if (pages[path]) return layout(path, ...pages[path](), cssVersion,
    banner ? { image: cardPath(banner.image) } : undefined);
  let title, body;
  if (route.kind === "events") {
    const show = item;
    const facts = [
      ["Venue", location(show)],
      ["Doors", show.doors && timeFormat.format(asDate(show.doors))],
      [
        "Music",
        show.start?.length > 10 &&
          timeFormat.format(asDate(show.start)) + " Mountain Time",
      ],
      ["Age", show.age],
      ["Price", show.price],
      ["Lineup", lineup(show)],
      ["Tickets", !isPast(show) && show.ticketStatus],
    ];
    const tickets = isPast(show)
      ? '<a class="rule-link" href="/events/">Upcoming shows</a>'
      : ticketLink(show);
    [title, body] = [
      show.name,
      heading(show.name, "", "events") +
        `<section class="paper block"><div class="wrap event-layout${show.image ? "" : " no-cover"}">` +
        (show.image
          ? '<div class="full-flyer">' +
            photoTag(show, {
              eager: true,
              sizes: "(max-width:700px) 85vw, 600px",
            }) +
            "</div>"
          : "") +
        "<div>" +
        (show.start ? "<h2>" + dateTag(show.start) + "</h2>" : "") +
        '<dl class="facts">' +
        facts
          .filter(([, v]) => v)
          .map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>")
          .join("") +
        "</dl>" +
        (tickets ? '<p class="ticket-action">' + tickets + "</p>" : "") +
        '<div class="prose">' +
        show.body +
        "</div></div></div></section>" +
        related(
          "Related posts",
          "stories",
          posts
            .filter((p) => p.events.includes(show.id))
            .sort(postOrder)
            .map((item) => postCard(item))
            .join(""),
        ),
    ];
  }
  if (route.kind === "artists") {
    const a = item;
    [title, body] = [
      a.name,
      heading(
        a.name,
        [a.genre, a.home].filter(Boolean).join(" · "),
        "artists",
      ) +
        `<section class="artists"><div class="wrap duo${a.image ? "" : " no-cover"}">` +
        (a.image
          ? '<div class="portrait">' +
            photoTag(a, {
              eager: true,
              sizes: "(max-width:700px) 89vw, 640px",
            }) +
            "</div>"
          : "") +
        "<div>" +
        '<div class="prose">' +
        a.body +
        "</div>" +
        "<p>" +
        [
          ...a.links.map(
            ([k, url]) => `<a class="rule-link" href="${url}">${k}</a>`,
          ),
          `<a class="rule-link" href="mailto:${email}">Booking</a>`,
        ].join(" ") +
        "</p></div></div></section>" +
        related(
          "Related events",
          "show-grid",
          events
            .filter((e) => e.lineup.includes(a.id))
            .sort(eventOrder)
            .map((item) => showCard(item))
            .join(""),
        ) +
        related(
          "Related posts",
          "stories",
          posts
            .filter((p) => p.artists.includes(a.id))
            .sort(postOrder)
            .map((item) => postCard(item))
            .join(""),
        ),
    ];
  }
  if (route.kind === "posts") {
    const p = item;
    const relatedEvents = events
      .filter((e) => p.events.includes(e.id))
      .sort(eventOrder)
      .map((item) => showCard(item))
      .join("");
    const relatedArtists = artists
      .filter((a) => p.artists.includes(a.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((item) => artistCard(item))
      .join("");
    [title, body] = [
      p.name,
      heading(p.name, p.summary, "posts") +
        '<article class="paper block"><div class="wrap article"><p class="meta">' +
        postMeta(p) +
        (p.byline ? " · " + p.byline : "") +
        "</p>" +
        photoTag(p, { eager: true, sizes: "(max-width:740px) 89vw, 740px" }) +
        '<div class="prose">' +
        p.body +
        "</div>" +
        '<a class="rule-link" href="/posts/">Back to posts</a></div></article>' +
        related("Related events", "show-grid", relatedEvents) +
        related("Related artists", "people-grid", relatedArtists),
    ];
  }

  if (item) body += gallerySection(content, route.kind, item);
  return layout(path, title, body, cssVersion, item);
}

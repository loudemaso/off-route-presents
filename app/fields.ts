// Values use the existing per-Field text column. Compound values are validated
// and committed together, with one lock per link or picture.
const title = (value: string) => ({
  value,
  max: 100,
  rich: false,
  kind: "plain" as const,
});
const description = (value: string) => ({
  value,
  max: 320,
  rich: false,
  kind: "plain" as const,
});
const formatted = (value: string) => ({
  value,
  max: 6000,
  rich: true,
  kind: "rich" as const,
});
const label = (value: string, max = 120) => ({
  value,
  max,
  rich: false,
  kind: "label" as const,
});
export type LinkValue = { text: string; url: string };
export type PictureValue = { src: string; alt: string; credit: string };
const link = (text: string, url: string) => ({
  value: JSON.stringify({ text, url }),
  max: 3200,
  rich: false,
  kind: "link" as const,
});
export const pictureLimit = 300000;
const picture = (filename: string, alt: string, credit = "") => ({
  value: JSON.stringify({ src: "/Resources/Brand/" + filename, alt, credit }),
  max: pictureLimit,
  rich: false,
  kind: "picture" as const,
});
const email = "brie@offroutepresents.com";
const social = "https://www.instagram.com/offroutepresents/";
const logo = picture("off-route-white-wordmark.png", "Off Route Presents");

export const fields = {
  "homepage.hero.title": title("Follow the music."),
  "homepage.hero.accent": title("Find your people."),
  "homepage.hero.description": description(
    "Independent artist management, booking & live events in Denver, Colorado.",
  ),
  "homepage.about.title": title("About Off Route"),
  "homepage.about.body": formatted(
    "<p>Off Route Presents is a newly launched Denver-based independent artist management, booking and live events company built around a simple idea: introducing good people to good people. We're focused on creating opportunities for artists, breaking down barriers in the music industry, and building a community where people can collaborate, learn from one another and lift each other up. We believe music discovery, meaningful connections, and the confidence to pursue your passion go hand in hand.</p>",
  ),
  "homepage.newsletter.title": title("Sign up for updates"),
  "homepage.newsletter.description": description(
    "Newsletter coming soon. Get updates on shows, artists, and what’s happening in Denver’s music scene.",
  ),
  "homepage.founder.title": title("Meet the Founder"),
  "homepage.founder.body": formatted(
    "<p>Hi, I'm Brie, the founder of Off Route Presents. I'm an artist manager, booking agent, and event producer based in Denver. I've always loved connecting people, and music has been one of the most meaningful ways I've found to do that.</p>\n          <p>I started Off Route because I believe talented artists deserve opportunities to be heard, and that music has the power to bring people together in ways that go far beyond the dance floor. My goal is to open doors for artists, instill confidence in their abilities and create spaces where we can collaborate, learn from one another and lift each other up. I want people to discover new music, feel supported in pursuing their passions, and find their people along the way.</p>",
  ),
  "homepage.collective.title": title("The Off Route Collective"),
  "homepage.collective.body": formatted(
    "<p>Meet the independent creatives who help shape Off Route’s identity and bring our vision to life through design, technology, and live music production.</p>",
  ),

  "homepage.events.title": title("Events"),
  "homepage.artists.title": title("Artists"),
  "homepage.posts.title": title("Posts"),
  "events.hero.title": title("Events"),
  "events.upcoming.title": title("Upcoming Events"),
  "events.past.title": title("Past Events"),
  "artists.hero.title": title("Artists"),
  "posts.hero.title": title("Posts"),
  "gallery.hero.title": title("Gallery"),
  "merch.hero.title": title("Merch"),
  "merch.hero.description": description(
    "Off Route and artist merch coming soon.",
  ),
  "contact.hero.title": title("Get in touch"),
  "homepage.hero.logo": logo,
  "homepage.founder.photo": picture(
    "brie-founder-portrait.jpg",
    "Brie, founder of Off Route Presents",
  ),
  "homepage.founder.caption": label("Brie", 36),
  "homepage.events.more": link("All events", "/events/"),
  "homepage.artists.more": link("All artists", "/artists/"),
  "homepage.posts.more": link("All posts", "/posts/"),
  "homepage.newsletter.label": label("Email address"),
  "homepage.newsletter.placeholder": label("Preview only"),
  "homepage.newsletter.submit": label("Sign up"),
  "homepage.newsletter.success": label(
    "Preview only. No address was submitted.",
    320,
  ),
  "collective.megan.photo": picture(
    "megan-hamilton-live.jpg",
    "Megan Hamilton performing behind the decks with one arm raised",
    "Photo by Brittany Teuber",
  ),
  "collective.megan.name": label("Megan Hamilton"),
  "collective.megan.role": label("Graphic Design & Creative Branding"),
  "collective.megan.bio": label(
    "Megan helps shape Off Route\u2019s visual identity through branding, show artwork and artist merchandise.",
    1200,
  ),
  "collective.megan.email": link(
    "Email Megan",
    "mailto:igloostudiosllc@gmail.com",
  ),
  "collective.megan.instagram": link(
    "Instagram",
    "https://www.instagram.com/meganfknhamilton/",
  ),
  "collective.lou.photo": picture("lou-demaso.webp", "Lou DeMaso", ""),
  "collective.lou.name": label("Lou DeMaso"),
  "collective.lou.role": label("Website Design & Development"),
  "collective.lou.bio": label(
    "Lou designed and developed the Off Route Presents website and also works in live music photography.",
    1200,
  ),
  "collective.lou.email": link("Email Lou", "mailto:loudemaso@gmail.com"),
  "collective.lou.website": link("Website", "https://louisdemaso.com/home/"),
  "collective.jacob.photo": picture("jacob-butler.jpg", "Jacob Butler", ""),
  "collective.jacob.name": label("Jacob Butler"),
  "collective.jacob.role": label("Lighting, Visuals & Live Production"),
  "collective.jacob.bio": label(
    "Beyond his work as Butl3r, Jacob brings live music experiences to life through lighting design, VJ performances and livestream production.",
    1200,
  ),
  "collective.jacob.email": link(
    "Email Tubular LD",
    "mailto:tubularld@gmail.com",
  ),
  "collective.jacob.management": link(
    "Email Keep The Dream Alive",
    "mailto:ktdacharitystream@gmail.com",
  ),
  "collective.jacob.website": link("Website", "https://butl3rmusic.com/"),
  "collective.jacob.instagram": link(
    "Instagram",
    "https://www.instagram.com/th3.butl3r/",
  ),
  "footer.brand.logo": logo,
  "footer.brand.tagline": label("Follow the music.\nFind your people.", 250),
  "footer.contact.title": label("Contact Off Route"),
  "footer.contact.email": link(email, "mailto:" + email),
  "footer.social.title": label("Follow Off Route"),
  "footer.social.instagram": link("@offroutepresents", social),
  "contact.hero.prompt": label("Questions or ideas? Email Brie at"),
  "contact.hero.email": link(email, "mailto:" + email),
  "contact.hero.message": label("Or send us a DM"),
  "contact.hero.instagram": link("@offroutepresents", social),
  "artists.detail.booking": link("Booking", "mailto:" + email),
  "artists.detail.back": link("All artists", "/artists/"),
  "events.detail.back": link("All events", "/events/"),
  "posts.detail.back": link("All posts", "/posts/"),
  "posts.detail.return": link("Back to posts", "/posts/"),
  "events.detail.upcoming": link("Upcoming shows", "/events/"),
  "events.facts.venue": label("Venue"),
  "events.facts.doors": label("Doors"),
  "events.facts.music": label("Music"),
  "events.facts.age": label("Age"),
  "events.facts.price": label("Price"),
  "events.facts.lineup": label("Lineup"),
  "events.facts.tickets": label("Tickets"),
  "related.section.artists": label("Related artists"),
  "related.section.events": label("Related events"),
  "related.section.posts": label("Related posts"),
  "gallery.section.title": label("Gallery"),
  "gallery.viewer.play": label("Play video"),
  "gallery.viewer.failed": label("This photo couldn’t load. Please try again."),
  "gallery.viewer.related": label("Related"),
  "gallery.viewer.events": label("Events"),
  "gallery.viewer.artists": label("Artists"),
  "gallery.viewer.posts": label("Posts"),
  "events.upcoming.empty": label("New dates coming soon."),
  "events.past.empty": label("Past shows coming soon."),
  "artists.roster.empty": label("Roster coming soon."),
  "artists.roster.contact": link("Contact Brie", "/contact/"),
  "posts.list.empty": label("Stories coming soon."),
  "gallery.list.empty": label("Photos coming soon."),
  "receipt.hero.title": label("Thanks for signing up"),
  "receipt.hero.body": label("You’re on the list for Off Route updates.", 320),
  "receipt.hero.home": link("Back to home", "/"),
  "missing.hero.title": label("Lost the trail?"),
  "missing.hero.body": label(
    "We couldn’t find that page. Check the address or head back to the shows.",
    320,
  ),
  "missing.hero.link": link("Explore events", "/events/"),
  "error.hero.title": label("We’ll be back soon"),
  "error.hero.body": label(
    "We can’t load the site right now. Please try again shortly.",
    320,
  ),
  "error.hero.link": link("Contact Off Route", "/contact/"),
} satisfies Record<
  `${string}.${string}.${string}`,
  { value: string; max: number; rich: boolean; kind: string }
>;

export type Key = keyof typeof fields;
export function validKey(key: unknown): key is Key {
  return typeof key === "string" && Object.hasOwn(fields, key);
}
export type State = {
  revision: number;
  locks: Partial<Record<Key, boolean>>;
  edits: Partial<Record<Key, string>>;
};
export type Access = { id: string; token: string };
export const base: State = {
  revision: 0,
  locks: { "homepage.hero.title": true, "homepage.hero.accent": true },
  edits: {},
};

// Only literal safe site paths, anchors and explicit supported protocols.
export function validDestination(raw: string) {
  const url = raw.trim();
  if (
    !url ||
    url.length > 2048 ||
    /[\s\\\u0000-\u001f\u007f]|%0[ad]/i.test(url)
  )
    return false;
  if (/^\/(?!\/)|^#./.test(url)) return true;
  if (
    /^mailto:[^@?]+@[^@?]+(?:\?.*)?$/i.test(url) ||
    /^tel:\+?[0-9().-]+$/i.test(url)
  )
    return true;
  if (!/^https?:\/\/[^/]/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return !!parsed.hostname && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function compoundValue(key: Key, raw: string) {
  const spec = fields[key];
  if (raw.length > spec.max) return null;
  try {
    const v = JSON.parse(raw);
    if (
      spec.kind === "link" &&
      typeof v.text === "string" &&
      typeof v.url === "string" &&
      v.text.trim() &&
      v.text.length <= 160 &&
      validDestination(v.url)
    )
      return JSON.stringify({ text: v.text.trim(), url: v.url.trim() });
    if (
      spec.kind === "picture" &&
      typeof v.src === "string" &&
      typeof v.alt === "string" &&
      v.alt.trim() &&
      v.alt.length <= 240 &&
      typeof v.credit === "string" &&
      v.credit.length <= 120 &&
      (v.src === JSON.parse(spec.value).src ||
        /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          v.src,
        ))
    )
      return JSON.stringify({
        src: v.src,
        alt: v.alt.trim(),
        credit: v.credit.trim(),
      });
  } catch {
    return null;
  }
  return null;
}

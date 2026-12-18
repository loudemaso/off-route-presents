import { widgetCopy } from "./widget-copy.ts";
export const site = "off-route-presents/react-refactor";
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
  appearance: "portrait" as Appearance,
  credit: true,
  block: true,
});
const email = "brie@offroutepresents.com";
const social = "https://www.instagram.com/offroutepresents/";
const logo = {
  ...picture("off-route-white-wordmark.png", "Off Route Presents"),
  appearance: "wordmark" as const,
  block: false,
  credit: false,
  uploadLabel: "Choose logo",
  transparent: true,
};

export type Appearance = "portrait" | "print" | "wordmark" | "heroWordmark";
type Spec = {
  appearance?: Appearance;
  multiline?: boolean;
  shared?: boolean;
  more?: boolean;
  credit?: boolean;
  block?: boolean;
  transparent?: boolean;
  uploadLabel?: string;

  value: string;
  max: number;
  rich: boolean;
  kind: "plain" | "rich" | "label" | "picture" | "link";
  locked?: boolean;
  legacy?: string;
};
type Identifier = `${string}.${string}`;
type PropertyKey<Id extends Identifier, Name extends string, S> = S extends {
  legacy: infer K extends string;
}
  ? K
  : `${Id}.${Name}`;

// IDs belong to content, independent of function names, JSX position and copy.
// Explicit aliases keep the original database keys when grouping older Fields.
function alias<const K extends string>(legacy: K, spec: Spec) {
  return { ...spec, legacy };
}
export function defineComponent<
  const T extends string,
  const Id extends Identifier,
  const P extends Record<string, Spec>,
>(
  type: T,
  id: Id,
  props: P,
  options: { shared?: boolean; more?: boolean } = {},
) {
  if (!/^[a-z]+[.][a-z]+$/.test(id) || !/^[A-Z][A-Za-z]+$/.test(type))
    throw Error("Invalid component " + id);
  const keys = Object.fromEntries(
    Object.entries(props).map(([name, spec]) => [
      name,
      spec.legacy ?? id + "." + name,
    ]),
  ) as {
    [N in keyof P & string]: PropertyKey<Id, N, P[N]>;
  };
  return { type, id, props, keys, options, source: "static" as const };
}

// The slots and editor types belong to the card. Instances supply the content
// and named links, never an array index or an inferred name from the photo.
function personCard<
  const I extends Identifier,
  const L extends Record<string, ReturnType<typeof link>>,
>(
  id: I,
  photo: ReturnType<typeof picture>,
  name: ReturnType<typeof label>,
  role: ReturnType<typeof label>,
  bio: ReturnType<typeof label>,
  links: L,
) {
  const component = defineComponent("PersonCard", id, {
    photo,
    name,
    role,
    bio,
    ...links,
  });
  const linkKeys = Object.keys(links).map(
    (k) => component.keys[k as keyof L & string],
  );
  return { ...component, linkKeys };
}

export const components = [
  defineComponent("Hero", "homepage.hero", {
    title: { ...title("Follow the music."), locked: true },
    accent: { ...title("Find your people."), locked: true },
    description: description(
      "Independent artist management, booking & live events in Denver, Colorado.",
    ),
    logo: { ...logo, appearance: "heroWordmark" },
  }),
  defineComponent("Story", "homepage.about", {
    title: title("About Off Route"),
    body: formatted(
      "<p>Off Route Presents is a newly launched Denver-based independent artist management, booking and live events company built around a simple idea: introducing good people to good people. We're focused on creating opportunities for artists, breaking down barriers in the music industry, and building a community where people can collaborate, learn from one another and lift each other up. We believe music discovery, meaningful connections, and the confidence to pursue your passion go hand in hand.</p>",
    ),
  }),
  defineComponent("Newsletter", "homepage.newsletter", {
    title: title("Sign up for updates"),
    description: description(
      "Newsletter coming soon. Get updates on shows, artists, and what’s happening in Denver’s music scene.",
    ),
    label: label(widgetCopy["homepage.newsletter.label"]),
    placeholder: label(widgetCopy["homepage.newsletter.placeholder"]),
    submit: label(widgetCopy["homepage.newsletter.submit"]),
    success: {
      ...label(widgetCopy["homepage.newsletter.success"], 320),
      more: true,
    },
  }),
  defineComponent("Founder", "homepage.founder", {
    title: title("Meet the Founder"),
    body: formatted(
      "<p>Hi, I'm Brie, the founder of Off Route Presents. I'm an artist manager, booking agent, and event producer based in Denver. I've always loved connecting people, and music has been one of the most meaningful ways I've found to do that.</p>\n          <p>I started Off Route because I believe talented artists deserve opportunities to be heard, and that music has the power to bring people together in ways that go far beyond the dance floor. My goal is to open doors for artists, instill confidence in their abilities and create spaces where we can collaborate, learn from one another and lift each other up. I want people to discover new music, feel supported in pursuing their passions, and find their people along the way.</p>",
    ),
    photo: {
      ...picture(
        "brie-founder-portrait.jpg",
        "Brie, founder of Off Route Presents",
      ),
      appearance: "print",
      block: false,
    },
    caption: label("Brie", 36),
  }),
  defineComponent("Story", "homepage.collective", {
    title: title("The Off Route Collective"),
    body: formatted(
      "<p>Meet the independent creatives who help shape Off Route’s identity and bring our vision to life through design, technology, and live music production.</p>",
    ),
  }),
  defineComponent("SectionHead", "homepage.events", {
    title: title("Events"),
    more: link("All events", "/events/"),
  }),
  defineComponent("SectionHead", "homepage.artists", {
    title: title("Artists"),
    more: link("All artists", "/artists/"),
  }),
  defineComponent("SectionHead", "homepage.posts", {
    title: title("Posts"),
    more: link("All posts", "/posts/"),
  }),
  defineComponent("PageTitle", "events.hero", { title: title("Events") }),
  defineComponent("EventList", "events.upcoming", {
    title: title("Upcoming Events"),
    empty: { ...label("New dates coming soon."), more: true },
  }),
  defineComponent("EventList", "events.past", {
    title: title("Past Events"),
    empty: { ...label("Past shows coming soon."), more: true },
  }),
  defineComponent("PageTitle", "artists.hero", { title: title("Artists") }),
  defineComponent("PageTitle", "posts.hero", { title: title("Posts") }),
  defineComponent("PageTitle", "gallery.hero", { title: title("Gallery") }),
  defineComponent("MerchIntro", "merch.hero", {
    title: title("Merch"),
    description: description("Off Route and artist merch coming soon."),
  }),
  defineComponent("Contact", "contact.hero", {
    title: title("Get in touch"),
    prompt: label("Questions or ideas? Email Brie at"),
    email: link(email, "mailto:" + email),
    message: label("Or send us a DM"),
    instagram: link("@offroutepresents", social),
  }),
  personCard(
    "collective.megan",
    picture(
      "megan-hamilton-live.jpg",
      "Megan Hamilton performing behind the decks with one arm raised",
      "Photo by Brittany Teuber",
    ),
    label("Megan Hamilton"),
    label("Graphic Design & Creative Branding"),
    label(
      "Megan helps shape Off Route\u2019s visual identity through branding, show artwork and artist merchandise.",
      1200,
    ),
    {
      email: link("Email Megan", "mailto:igloostudiosllc@gmail.com"),
      instagram: link(
        "Instagram",
        "https://www.instagram.com/meganfknhamilton/",
      ),
    },
  ),
  personCard(
    "collective.lou",
    picture("lou-demaso.webp", "Lou DeMaso", ""),
    label("Lou DeMaso"),
    label("Website Design & Development"),
    label(
      "Lou designed and developed the Off Route Presents website and also works in live music photography.",
      1200,
    ),
    {
      email: link("Email Lou", "mailto:loudemaso@gmail.com"),
      website: link("Website", "https://louisdemaso.com/home/"),
    },
  ),
  personCard(
    "collective.jacob",
    picture("jacob-butler.jpg", "Jacob Butler", ""),
    label("Jacob Butler"),
    label("Lighting, Visuals & Live Production"),
    label(
      "Beyond his work as Butl3r, Jacob brings live music experiences to life through lighting design, VJ performances and livestream production.",
      1200,
    ),
    {
      email: link("Email Tubular LD", "mailto:tubularld@gmail.com"),
      management: link(
        "Email Keep The Dream Alive",
        "mailto:ktdacharitystream@gmail.com",
      ),
      website: link("Website", "https://butl3rmusic.com/"),
      instagram: link("Instagram", "https://www.instagram.com/th3.butl3r/"),
    },
  ),
  defineComponent(
    "Footer",
    "global.footer",
    {
      brandLogo: alias("footer.brand.logo", logo),
      brandTagline: alias("footer.brand.tagline", {
        ...label("Follow the music.\nFind your people.", 250),
        multiline: true,
      }),
      contactTitle: alias("footer.contact.title", label("Contact Off Route")),
      contactEmail: alias(
        "footer.contact.email",
        link(email, "mailto:" + email),
      ),
      socialTitle: alias("footer.social.title", label("Follow Off Route")),
      socialInstagram: alias(
        "footer.social.instagram",
        link("@offroutepresents", social),
      ),
    },
    { shared: true },
  ),
  defineComponent(
    "ArtistDetail",
    "artists.detail",
    {
      booking: link("Booking", "mailto:" + email),
      back: link("All artists", "/artists/"),
    },
    { shared: true },
  ),
  defineComponent(
    "EventDetail",
    "events.detail",
    {
      back: link("All events", "/events/"),
      upcoming: link("Upcoming shows", "/events/"),
    },
    { shared: true },
  ),
  defineComponent(
    "PostDetail",
    "posts.detail",
    {
      back: link("All posts", "/posts/"),
      return: link("Back to posts", "/posts/"),
    },
    { shared: true },
  ),
  defineComponent(
    "EventFacts",
    "events.facts",
    {
      venue: label("Venue"),
      doors: label("Doors"),
      music: label("Music"),
      age: label("Age"),
      price: label("Price"),
      lineup: label("Lineup"),
      tickets: label("Tickets"),
    },
    { shared: true },
  ),
  defineComponent(
    "Related",
    "related.section",
    {
      artists: label("Related artists"),
      events: label("Related events"),
      posts: label("Related posts"),
    },
    { shared: true },
  ),
  defineComponent("GalleryHeading", "gallery.section", {
    title: label("Gallery"),
  }),
  defineComponent(
    "GalleryViewer",
    "gallery.viewer",
    {
      play: label(widgetCopy["gallery.viewer.play"]),
      failed: label(widgetCopy["gallery.viewer.failed"]),
      related: label(widgetCopy["gallery.viewer.related"]),
      events: label(widgetCopy["gallery.viewer.events"]),
      artists: label(widgetCopy["gallery.viewer.artists"]),
      posts: label(widgetCopy["gallery.viewer.posts"]),
    },
    { more: true },
  ),
  defineComponent(
    "ArtistList",
    "artists.roster",
    {
      empty: label("Roster coming soon."),
      contact: link("Contact Brie", "/contact/"),
    },
    { more: true },
  ),
  defineComponent(
    "PostList",
    "posts.list",
    {
      empty: label("Stories coming soon."),
    },
    { more: true },
  ),
  defineComponent(
    "GalleryList",
    "gallery.list",
    {
      empty: label("Photos coming soon."),
    },
    { more: true },
  ),
  defineComponent(
    "Receipt",
    "receipt.hero",
    {
      title: label("Thanks for signing up"),
      body: label("You’re on the list for Off Route updates.", 320),
      home: link("Back to home", "/"),
    },
    { more: true },
  ),
  defineComponent(
    "MissingPage",
    "missing.hero",
    {
      title: label("Lost the trail?"),
      body: label(
        "We couldn’t find that page. Check the address or head back to the shows.",
        320,
      ),
      link: link("Explore events", "/events/"),
    },
    { more: true },
  ),
  defineComponent(
    "ErrorPage",
    "error.hero",
    {
      title: label(widgetCopy["error.hero.title"]),
      body: label(widgetCopy["error.hero.body"], 320),
      link: { ...link("", ""), value: widgetCopy["error.hero.link"] },
    },
    { more: true },
  ),
] as const;
type Component = (typeof components)[number];
export type InstanceId = Component["id"];
export type ComponentType = Component["type"];
type KeysOf<C> = C extends { keys: infer P } ? P[keyof P] : never;
export type Key = KeysOf<Component>;
export const instances = Object.fromEntries(
  components.map((c) => [c.id, c]),
) as {
  [C in Component as C["id"]]: C;
};
export const people = components.filter((c) => c.type === "PersonCard");

type RegisteredField = Spec & {
  instance: InstanceId;
  type: ComponentType;
  property: string;
  source: "static";
};
function register() {
  const map = {} as Record<Key, RegisteredField>;
  const ids = new Set<string>();
  for (const c of components) {
    if (ids.has(c.id)) throw Error("Duplicate instance " + c.id);
    ids.add(c.id);
    for (const [property, key] of Object.entries(c.keys) as [string, Key][]) {
      if (!/^[a-z]+[.][a-z]+[.][a-z]+$/.test(key) || Object.hasOwn(map, key))
        throw Error("Invalid or duplicate Field " + key);
      const spec: Spec = c.props[property as keyof typeof c.props];
      if (!spec.value || spec.value.length > spec.max)
        throw Error("Invalid default " + key);
      map[key] = {
        ...c.options,
        ...spec,
        property,
        instance: c.id,
        type: c.type,
        source: c.source,
      };
    }
  }
  return map;
}
export const fields = register();
export const fieldKeys = Object.keys(fields) as Key[];
export type LockScope = "instance" | "type";
export function scopeId(key: Key, scope: LockScope) {
  return scope + ":" + fields[key][scope];
}
export function parentLocked(state: State, key: Key) {
  return !!(
    state.groups[scopeId(key, "type")] || state.groups[scopeId(key, "instance")]
  );
}
export function isLocked(state: State, key: Key) {
  return parentLocked(state, key) || !!state.locks[key];
}
export function content(state: State, key: Key) {
  return state.edits[key] ?? state.defaults[key] ?? fields[key].value;
}
export function validKey(key: unknown): key is Key {
  return typeof key === "string" && Object.hasOwn(fields, key);
}
export type State = {
  revision: number;
  groups: Record<string, boolean>;
  defaults: Partial<Record<Key, string>>;
  locks: Partial<Record<Key, boolean>>;
  edits: Partial<Record<Key, string>>;
};
export type Access = { id: string; token: string };
export const base: State = {
  revision: 0,
  locks: Object.fromEntries(
    fieldKeys.filter((k) => fields[k].locked).map((k) => [k, true]),
  ),
  groups: {},
  defaults: Object.fromEntries(fieldKeys.map((k) => [k, fields[k].value])),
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

export function compoundValue(
  key: Key,
  raw: string,
  original = fields[key].value,
) {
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
      (v.src === JSON.parse(original).src ||
        /^media:[0-9a-f]{64}$/.test(v.src) ||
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
export const extraFields = fieldKeys.filter((k) => fields[k].more);

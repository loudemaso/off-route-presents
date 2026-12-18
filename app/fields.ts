// Shared by React and the preview API. Only page-owned copy belongs here.
const title = (value: string) => ({ value, max: 100, rich: false });
const description = (value: string) => ({ value, max: 320, rich: false });
const formatted = (value: string) => ({ value, max: 6000, rich: true });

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
} satisfies Record<
  `${string}.${string}.${string}`,
  { value: string; max: number; rich: boolean }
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

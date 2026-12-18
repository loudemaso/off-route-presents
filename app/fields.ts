export const labels = {
  events: "Events heading",
  upcoming: "Upcoming events",
  past: "Past events",
  artists: "Artists heading",
  posts: "Posts heading",
  gallery: "Gallery heading",
  merch: "Merch heading",
  merchCopy: "Merch copy",
  contact: "Contact heading",
  banner: "Banner photo",
  tagline: "Headline",
  accent: "Second line",
  sub: "Description",
  heading: "About heading",
  about: "About copy",
  signup: "Newsletter heading",
  news: "Newsletter copy",
  founder: "Founder heading",
  bio: "Founder bio",
  collective: "Collective heading",
  intro: "Collective introduction",
};
export type Key = keyof typeof labels | `name:${string}` | `summary:${string}`;
export function validKey(key: string): key is Key {
  return (
    Object.hasOwn(labels, key) ||
    /^(name|summary):[a-zA-Z0-9-]{1,80}$/.test(key)
  );
}
export function fieldLabel(key: Key) {
  return key.startsWith("name:")
    ? "Title"
    : key.startsWith("summary:")
      ? "Summary"
      : labels[key as keyof typeof labels];
}
export type Values = Partial<Record<Key, string>>;
export type State = {
  revision: number;
  locks: Partial<Record<Key, boolean>>;
  edits: Partial<Values>;
};
export type Access = { id: string; token: string };
export const rich = (k: Key) => k === "about" || k === "bio" || k === "intro";
export const limit = (k: Key) =>
  rich(k)
    ? 6000
    : k === "sub" || k === "news"
      ? 320
      : k.startsWith("summary:")
        ? 1200
        : k.startsWith("name:")
          ? 300
          : 100;
export const base: State = {
  revision: 0,
  locks: { tagline: true, accent: true },
  edits: {},
};
export type Photo = { url: string; alt: string };

export const labels = {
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
export type Key = keyof typeof labels;
export type Values = Record<Key, string>;
export type State = {
  revision: number;
  locks: Partial<Record<Key, boolean>>;
  edits: Partial<Values>;
};
export type Access = { id: string; token: string };
export const rich = (k: Key) => k === "about" || k === "bio" || k === "intro";
export const limit = (k: Key) =>
  rich(k) ? 6000 : k === "sub" || k === "news" ? 320 : 100;
export const base: State = {
  revision: 0,
  locks: { tagline: true, accent: true },
  edits: {},
};
export type Photo = { url: string; alt: string };

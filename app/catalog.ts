import {
  compareArtists,
  stage,
  homepagePhoto,
  eventPast,
  ticketLabel,
} from "../catalog-rules.mjs";
import { cache } from "react";
import { fetchPublishedCatalog, SITE_ORIGIN } from "../shared-catalog.mjs";
import { cardPath } from "../share-card.mjs";
import type { Metadata } from "next";
export type Kind = "events" | "artists" | "posts";
export type Item = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  body: string;
  image?: string;
  alt?: string;
  imageHeight?: number;
  imageWidth?: number;
};
export type Artist = Item & {
  order?: number | null;
  genre: string;
  home: string;
  links: [string, string][];
};
export type Show = Item & {
  start: string;
  timeZone?: string;
  doors: string;
  venue: string;
  area: string;
  city: string;
  state: string;
  age: string;
  price: string;
  ticket: string;
  ticketStatus: string;
  lineup: string[];
};
export type Post = Item & {
  date: string;
  category: string;
  byline: string;
  events: string[];
  artists: string[];
};
export type Media = Item &
  Record<Kind, string[]> & {
    order?: number | null;
    created: string;
    homepageBanner: boolean;
    hideFromGallery: boolean;
    video?: string;
    credit?: string;
  };
export type Catalog = {
  artists: Artist[];
  events: Show[];
  posts: Post[];
  gallery: Media[];
};
export const slugOK = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const detail = (kind: Kind, item: Item) =>
  "/" + kind + "/" + item.slug + "/";
// The published feed encodes text for HTML. Decode once before JSX escapes it.
// Only publisher-generated article bodies stay HTML.
const symbols: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};
const decode = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) => symbols[key]);
export const catalog = cache(async (): Promise<Catalog> => {
  const result: Catalog = await fetchPublishedCatalog();
  for (const rows of Object.values(result))
    for (const row of rows) {
      for (const [key, value] of Object.entries(row)) {
        if (key !== "body" && typeof value === "string")
          Object.assign(row, { [key]: decode(value) });
      }
      if ("links" in row)
        row.links = row.links.map(
          ([name, href]) => [decode(name), decode(href)] as [string, string],
        );
    }
  return result;
});
export { stage };
export { postOrder, eventOrder } from "../catalog-rules.mjs";
export function banner(c: Catalog) {
  const { image, alt } = homepagePhoto(c);
  return { image, alt };
}
const now = cache(() => new Date());

export function past(show: Show, at = now()) {
  return eventPast(show, at);
}
export function ticket(show: Show) {
  return ticketLabel(show, now());
}
export function roster(c: Catalog) {
  return c.artists.toSorted(compareArtists);
}
const descriptions: Record<string, string> = {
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
export function meta(
  path: string,
  name: string,
  item?: Item,
  hero?: string,
): Metadata {
  const title = name ? name + " | Off Route Presents" : "Off Route Presents";
  const description =
    item?.summary ||
    descriptions[path] ||
    descriptions["/" + path.split("/")[1] + "/"];
  const url = SITE_ORIGIN + path;
  const cover = hero ? cardPath(hero) : item?.image || stage;
  const image = {
    url: new URL(cover, SITE_ORIGIN).href,
    ...(hero
      ? {
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: "Off Route Presents logo over the homepage photo",
        }
      : {}),
  };
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: item && path.startsWith("/posts/") ? "article" : "website",
      title,
      description,
      url,
      images: [image],
    },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

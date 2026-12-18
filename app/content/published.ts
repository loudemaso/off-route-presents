import { publishedReader } from "./catalog-cache.ts";
import { cache } from "react";
import type { Catalog } from "../catalog";
import { fetchPublishedCatalog } from "../../shared-catalog.mjs";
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
export const publishedContent = cache(
  publishedReader(async (): Promise<Catalog> => {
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
  }),
);

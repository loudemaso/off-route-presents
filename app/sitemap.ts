import { catalog, slugOK, detail } from "./catalog";
import { SITE_ORIGIN } from "../shared-catalog.mjs";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const c = await catalog("sitemap");
  const paths = [
    "/",
    "/events/",
    "/artists/",
    "/posts/",
    "/gallery/",
    "/merch/",
    "/contact/",
  ];
  for (const k of ["artists", "posts", "events"] as const)
    for (const item of c[k])
      if (slugOK.test(item.slug)) paths.push(detail(k, item));
  return paths.map((path) => ({ url: SITE_ORIGIN + path }));
}

import { readPublished } from "../../content-store.mjs";
import { parseRoute, renderPage, errorPage, sitemap } from "../../render.mjs";
import { assetVersion } from "../../generated/assets.mjs";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
};

export function createSite({
  readContent = readPublished,
  render = renderPage,
} = {}) {
  return async function site(request, context) {
    const head = request.method === "HEAD";
    const failure = (status) =>
      new Response(head ? null : errorPage(status, assetVersion), {
        status,
        headers,
      });
    const path = new URL(request.url).pathname;
    try {
      if (path === "/sitemap.xml") {
        return new Response(head ? null : sitemap(await readContent(context)), {
          headers: {
            ...headers,
            "Content-Type": "application/xml; charset=utf-8",
          },
        });
      }
      const route = parseRoute(path);
      if (!route) return failure(404);
      const content =
        ["/contact/", "/merch/"].includes(route.path) ? null : await readContent(context);
      const html = render(route.path, content, assetVersion, new Date());
      if (!html) return failure(404);
      return new Response(head ? null : html, { headers });
    } catch (error) {
      console.error(error.message);
      return failure(503);
    }
  };
}
export default createSite();
export const config = {
  path: [
    "/sitemap.xml",
    "/",
    "/gallery",
    "/gallery/",
    "/events",
    "/events/*",
    "/artists",
    "/artists/*",
    "/posts",
    "/posts/*",
    "/merch",
    "/merch/",
    "/contact",
    "/contact/",
  ],
  method: ["GET", "HEAD"],
};

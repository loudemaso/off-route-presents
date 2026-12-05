import { isProduction, readPublished } from "../../content-store.mjs";
import { publicCatalog } from "../../shared-catalog.mjs";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

export function createPublishedCatalog({ readContent = readPublished } = {}) {
  return async (request, context) => {
    if (!isProduction(context)) return new Response("Not found", { status: 404, headers });
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
    try {
      const catalog = publicCatalog(await readContent(context));
      return new Response(request.method === "HEAD" ? null : JSON.stringify(catalog), {
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    } catch {
      return new Response("Published content is temporarily unavailable.", { status: 503, headers });
    }
  };
}

export default createPublishedCatalog();
export const config = { path: "/api/published-content", method: ["GET", "HEAD"] };

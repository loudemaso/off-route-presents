import { pictureLimit, fields, validKey, type Key } from "../../fields";
import { contentService, reply } from "../../content/service";
export async function POST(req: Request) {
  if (process.env.SITE_MODE !== "lab")
    return new Response(null, { status: 404 });
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({ error: "Invalid request" }, 403);
  const body = await req.text();
  if (body.length > pictureLimit + 2000)
    return reply({ error: "Too long" }, 413);
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }
  if (!b || typeof b !== "object")
    return reply({ error: "Invalid request" }, 400);
  try {
    if (
      body.length > 16000 &&
      !(
        b.action === "save" &&
        validKey(b.key) &&
        fields[b.key as Key].kind === "picture"
      )
    )
      return reply({ error: "Too long" }, 413);
    return await contentService.preview(b);
  } catch {
    return reply({ error: "Preview storage unavailable. Try again." }, 503);
  }
}

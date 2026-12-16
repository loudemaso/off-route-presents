import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { CONTENT_ORIGIN } from "../../shared-catalog.mjs";
import { cardPrefix, mediaName } from "../../share-card.mjs";

const width = 1200, height = 630;
let logo;

export async function composeCard(source) {
  logo ??= await sharp("Resources/Brand/off-route-white-wordmark.png")
    .resize({ width: 460 }).png().toBuffer();
  return sharp(source)
    .rotate()
    .resize(width, height, { fit: "cover", position: "centre" })
    .flatten({ background: "#10241c" })
    .composite([
      { input: { create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.32 } } } },
      { input: logo, gravity: "centre" },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

// Only request immutable public media from our own CDN. Previews need no
// production credentials. Old share URLs keep pointing at the original photo.
async function loadPhoto(name) {
  if (name === "default") return readFile("Resources/Placeholders/forest-dance-floor.webp");
  const result = await fetch(CONTENT_ORIGIN + "/content-images/" + name, {
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (result.status === 404) return null;
  if (!result.ok) throw Error("Banner unavailable");
  return Buffer.from(await result.arrayBuffer());
}

const failure = status => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function serveCard(request, load = loadPhoto) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith(cardPrefix) || !path.endsWith(".jpg")) return failure(404);
  const name = path.slice(cardPrefix.length, -4);
  if (name !== "default" && !mediaName.test(name)) return failure(404);
  try {
    const source = await load(name);
    if (!source) return failure(404);
    const jpeg = await composeCard(source);
    return new Response(request.method === "HEAD" ? null : jpeg, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpeg.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "Netlify-CDN-Cache-Control": "public, durable, max-age=31536000",
      },
    });
  } catch (error) {
    console.error("Share image generation failed", error.message);
    return failure(503);
  }
}
export default request => serveCard(request);
export const config = { path: "/share/*", method: ["GET", "HEAD"] };

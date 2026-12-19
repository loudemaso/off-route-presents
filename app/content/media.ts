import { reserve, sweep } from "./lifecycle.ts";
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import { imageSize } from "image-size";
import type { PictureValue } from "../fields";

// Object keys never come from a URL. Only the authenticated workspace service
// can request an object, after checking the current value of its Field.
const digest = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
function storage() {
  if (
    !process.env.LAB_DEPLOY ||
    (process.env.CONTEXT === "production" && process.env.SITE_MODE !== "live")
  )
    throw Error("Preview only");
  const local = process.env.LAB_DEPLOY === "local";
  const port = Number(process.env.LAB_BLOBS_PORT);
  if (local && (process.env.NETLIFY || !port || !process.env.LAB_BLOBS_TOKEN))
    throw Error("Start the local Blobs emulator");
  const blobs = getStore({
    ...(local
      ? {
          apiURL: "http://127.0.0.1:" + port,
          siteID: "local",
          token: process.env.LAB_BLOBS_TOKEN,
        }
      : {}),
    name:
      process.env.SITE_MODE === "live"
        ? "off-route-public-fields-v1"
        : process.env.SITE_MODE === "dev"
          ? "off-route-dev-fields-v1"
          : "off-route-react-refactor-images-v1",
    consistency: "strong",
  });
  return {
    sweep: (id: string) => sweep(id, blobs),
    async put(key: string, data: Uint8Array) {
      await blobs.set(key, Uint8Array.from(data).buffer, { onlyIfNew: true });
    },
    async get(key: string) {
      const bytes = await blobs.get(key, { type: "arrayBuffer" });
      if (!bytes) throw Error("Missing preview image");
      return new Uint8Array(bytes);
    },
  };
}
function mime(data: Uint8Array) {
  const { width, height, type } = imageSize(data);
  if (
    !width ||
    !height ||
    Math.max(width, height) > 1440 ||
    !type ||
    !["webp", "jpg", "png"].includes(type)
  )
    throw Error("Invalid image");
  return "image/" + (type === "jpg" ? "jpeg" : type);
}
export async function externalize(id: string, photo: PictureValue) {
  const [prefix, encoded] = photo.src.split(",");
  if (!encoded) return null;
  const data = Buffer.from(encoded, "base64");
  try {
    if (prefix !== "data:" + mime(data) + ";base64") return null;
  } catch {
    return null;
  }
  const hash = digest(data),
    key = id + "-" + hash,
    store = storage();
  await reserve(id, hash);
  await store.put(key, data);
  // Both new uploads and legacy conversions commit only after read-back.
  if (digest(await store.get(key)) !== hash)
    throw Error("Image verification failed");
  return JSON.stringify({ ...photo, src: "media:" + hash });
}
export async function imageResponse(id: string, src: string) {
  if (!/^media:[a-f0-9]{64}$/.test(src)) throw Error("Invalid media ID");
  const hash = src.slice(6);
  const bytes = await storage().get(id + "-" + hash);
  if (digest(bytes) !== hash) throw Error("Image verification failed");
  return new Response(Uint8Array.from(bytes), {
    headers: {
      "Content-Type": mime(bytes),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const maintainImages = (id: string) => storage().sweep(id);

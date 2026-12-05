import { previewContent } from "./preview-content.mjs";
import { isSamplePreview } from "./deploy-context.mjs";
import { getStore } from "@netlify/blobs";
import { PUBLISHED_KEY, snapshotContent } from "./published-content.mjs";
export const isProduction = (context) =>
  context?.deploy?.context === "production";
export function contentStore(context) {
  if (!isProduction(context))
    throw Error("Content is available only on the production deployment.");
  return getStore({
    name: "off-route-content-production",
    consistency: "strong",
  });
}
export async function readPublished(context) {
  if (isSamplePreview(context?.deploy?.context)) return previewContent();
  return snapshotContent(
    await contentStore(context).get(PUBLISHED_KEY, { type: "json" }),
  );
}
export async function writableStore(context) {
  return contentStore(context);
}

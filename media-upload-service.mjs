import { websitePermissions, websiteUser } from "./website-session.mjs";
import {
  ACTIVE_MEDIA_SOURCES,
  ACTIVE_RECEIPT_STORE,
} from "./media-intake-policy.mjs";
import { deployment } from "./generated/deployment.mjs";
import { IntakeError, idKey, isID } from "./media-import.mjs";
export const RECEIPT_STORE = "off-route-media-intake-test-v1";
const productionIDs = Object.values(ACTIVE_MEDIA_SOURCES).map(idKey);
function allowedBuild(build) {
  return build.siteId === "c6219a62-546a-47c1-8bc1-d670378ec22c" &&
    ((build.context === "production" && build.branch === "main") ||
     (build.context === "branch-deploy" && build.branch === "feature/gallery"));
}
export function accountTools(context, build = deployment) {
  if (!allowedBuild(build) || context?.deploy?.context !== build.context) return false;
  if (context?.deploy?.id && build.deployId && context.deploy.id !== build.deployId) return false;
  if (context?.site?.id && context.site.id !== build.siteId) return false;
  return true;
}
export function intakeConfig(env, build = deployment) {
  // Lou explicitly approved the publisher connection for the production website.
  // Explicit isolated-test configuration still takes precedence.
  if (!env.MEDIA_UPLOAD_MODE && !env.MEDIA_UPLOAD_TEST_ENABLED &&
      allowedBuild(build)) {
    env = {...env, MEDIA_UPLOAD_MODE: "active-media-drafts"};
  }
  if (env.MEDIA_UPLOAD_MODE === "active-media-drafts") {
    const token = env.MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN || env.NOTION_TOKEN;
    if (
      !token ||
      token !== token.trim() ||
      token === env.MEDIA_UPLOAD_TEST_NOTION_TOKEN?.trim() ||
      env.MEDIA_UPLOAD_ACTIVE_SOURCE ||
      env.MEDIA_UPLOAD_ACTIVE_SOURCES
    )
      return null;
    return {
      token,
      sources: ACTIVE_MEDIA_SOURCES,
      mode: "active-media-drafts",
      receiptStore: ACTIVE_RECEIPT_STORE,
    };
  }
  if (env.MEDIA_UPLOAD_MODE && env.MEDIA_UPLOAD_MODE !== "isolated-test")
    return null;
  let sources;
  try {
    sources = JSON.parse(env.MEDIA_UPLOAD_TEST_SOURCES || "{}");
  } catch {
    return null;
  }
  if (!sources || typeof sources !== "object" || Array.isArray(sources))
    return null;
  const denied = [...productionIDs, idKey(env.NOTION_GALLERY_SOURCE)];
  if (
    env.MEDIA_UPLOAD_TEST_ENABLED !== "isolated" ||
    !env.MEDIA_UPLOAD_TEST_NOTION_TOKEN ||
    env.MEDIA_UPLOAD_TEST_NOTION_TOKEN === env.NOTION_TOKEN ||
    !isID(sources.media)
  )
    return null;
  if (
    Object.keys(sources).some(
      (k) => !["media", "events", "artists", "posts"].includes(k),
    ) ||
    Object.values(sources).some(
      (id) => !isID(id) || denied.includes(idKey(id)),
    ) ||
    new Set(Object.values(sources).map(idKey)).size !==
      Object.values(sources).length
  )
    return null;
  return {
    token: env.MEDIA_UPLOAD_TEST_NOTION_TOKEN,
    sources,
    mode: "isolated-test",
    receiptStore: RECEIPT_STORE,
  };
}
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
export const json = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { ...privateHeaders, ...extra } });
// Production uses website Identity alone. The existing protected preview keeps
// both identities; its jobs are never adopted into the production namespace.
export async function requireUploader(identity = websiteUser, context, request) {
  const production = context?.deploy?.context === "production";
  const team = context?.user;
  if (!production && (typeof team?.id !== "string" || !team.id.trim() ||
      (team.expiresAt !== undefined && !(new Date(team.expiresAt).getTime() > Date.now()))))
    throw new IntakeError("Your Netlify preview session is missing or expired. Reload to sign in.", 401, "signin");
  const user = await identity(context, request);
  if (typeof user?.id !== "string" || !user.id.trim() ||
      (user.expiresAt !== undefined && !(new Date(user.expiresAt).getTime() > Date.now())))
    throw new IntakeError("Sign in to your website account to upload photos.", 401, "signin");
  if (production && !websitePermissions(user).upload)
    throw new IntakeError("This account does not have Media Upload access.", 403, "forbidden");
  return { id: JSON.stringify(production ? ["website-v2", user.id] : ["website-v1", team.id, user.id]) };
}

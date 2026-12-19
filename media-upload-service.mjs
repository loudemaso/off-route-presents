import { websitePermissions, websiteUser } from "./website-session.mjs";
import {
  ACTIVE_MEDIA_SOURCES,
  ACTIVE_RECEIPT_STORE,
} from "./media-intake-policy.mjs";
import { deployment } from "./generated/deployment.mjs";
import { IntakeError } from "./media-import.mjs";
import { target } from "./environments.mjs";
export function accountTools(context, build = deployment) {
  if (!target(build) || context?.deploy?.context !== build.context)
    return false;
  if (
    context?.deploy?.id &&
    build.deployId &&
    context.deploy.id !== build.deployId
  )
    return false;
  if (context?.site?.id && context.site.id !== build.siteId) return false;
  return true;
}
export function intakeConfig(env, build = deployment) {
  const policy = target(build);
  if (!policy || env.MEDIA_UPLOAD_MODE === "disabled") return null;
  if (!policy.publish)
    return {
      store: policy.uploads,
      notice:
        "Test uploads stay private on dev. They expire after 24 hours and never go to Notion.",
    };
  const token = env.MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN || env.NOTION_TOKEN;
  if (
    (env.MEDIA_UPLOAD_MODE &&
      env.MEDIA_UPLOAD_MODE !== "active-media-drafts") ||
    !token ||
    token !== token.trim() ||
    token === env.MEDIA_UPLOAD_TEST_NOTION_TOKEN?.trim() ||
    env.MEDIA_UPLOAD_TEST_ENABLED ||
    env.MEDIA_UPLOAD_ACTIVE_SOURCE ||
    env.MEDIA_UPLOAD_ACTIVE_SOURCES
  )
    return null;
  return {
    store: policy.uploads,
    token,
    sources: ACTIVE_MEDIA_SOURCES,
    receiptStore: ACTIVE_RECEIPT_STORE,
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
export async function requireUploader(
  identity = websiteUser,
  context,
  request,
) {
  const user = await identity(context, request);
  if (
    typeof user?.id !== "string" ||
    !user.id.trim() ||
    (user.expiresAt !== undefined &&
      !(new Date(user.expiresAt).getTime() > Date.now()))
  )
    throw new IntakeError(
      "Sign in to your website account to upload photos.",
      401,
      "signin",
    );
  if (!websitePermissions(user).upload)
    throw new IntakeError(
      "This account does not have Media Upload access.",
      403,
      "forbidden",
    );
  return { id: JSON.stringify(["website-v2", user.id]) };
}

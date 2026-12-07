import { websiteUser } from "./website-session.mjs";
import {
  ACTIVE_MEDIA_SOURCES,
  ACTIVE_RECEIPT_STORE,
  restrictIntakeClient,
} from "./media-intake-policy.mjs";
import { deployment } from "./generated/deployment.mjs";
import { getStore } from "@netlify/blobs";
import {
  IntakeError,
  TRANSFER_LIMIT,
  createNotionClient,
  importPhoto,
  normalizeMetadata,
  idKey,
  isID,
  fingerprint,
} from "./media-import.mjs";
export const RECEIPT_STORE = "off-route-media-intake-test-v1";
const productionIDs = [
  "42d2798711288191877a000bee6a2fef",
  "41d279871128808dad88000bf5cc8e34",
  "41d27987112880e9abab000b80711202",
  "41d27987112880448361000b549a7527",
];
export function previewOnly(context, build = deployment) {
  if (
    build.context !== "branch-deploy" ||
    build.branch !== "feature/gallery" ||
    build.siteId !== "c6219a62-546a-47c1-8bc1-d670378ec22c"
  )
    return false;
  if (context?.deploy?.context !== "branch-deploy") return false;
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
  // Lou explicitly approved the publisher connection for this protected branch.
  // Explicit isolated-test configuration still takes precedence.
  if (!env.MEDIA_UPLOAD_MODE && !env.MEDIA_UPLOAD_TEST_ENABLED &&
      build.context === "branch-deploy" && build.branch === "feature/gallery" &&
      build.siteId === "c6219a62-546a-47c1-8bc1-d670378ec22c") {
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
// The outer team account and website Identity account are separate checks.
export const teamUser = (context) => context?.user;
export async function requireUploader(identity = websiteUser, context, request) {
  const team = teamUser(context);
  if (typeof team?.id !== "string" || !team.id.trim() ||
      (team.expiresAt !== undefined && !(new Date(team.expiresAt).getTime() > Date.now())))
    throw new IntakeError("Your Netlify preview session is missing or expired. Reload to sign in.", 401, "signin");
  const user = await identity(context, request);
  if (typeof user?.id !== "string" || !user.id.trim() ||
      (user.expiresAt !== undefined && !(new Date(user.expiresAt).getTime() > Date.now())))
    throw new IntakeError("Sign in to your website account to upload photos.", 401, "signin");
  return { id: JSON.stringify(["website-v1", team.id, user.id]) };
}
async function readLimited(request, limit) {
  const size = Number(request.headers.get("content-length"));
  if (size > limit)
    throw new IntakeError("Each transfer must be 3 MB or smaller.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new IntakeError("Choose a photo.");
  const parts = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        throw new IntakeError("Each transfer must be 3 MB or smaller.", 413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts);
}
export async function relationOptions(client, sources) {
  const options = { events: [], artists: [], posts: [] };
  for (const kind of Object.keys(options)) {
    if (!sources[kind]) continue;
    let cursor;
    do {
      const result = await client(`data_sources/${sources[kind]}/query`, {
        filter: { property: "Status", status: { equals: "Published" } },
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      });
      for (const row of result.results) {
        if (
          row.archived ||
          row.in_trash ||
          row.properties?.Status?.status?.name !== "Published" ||
          idKey(row.parent?.data_source_id) !== idKey(sources[kind])
        )
          continue;
        const name = (row.properties?.Name?.title || [])
          .map((t) => t.plain_text ?? t.text?.content ?? "")
          .join("");
        if (name && isID(row.id)) options[kind].push({ id: row.id, name });
      }
      cursor = result.has_more && result.next_cursor;
      if (options[kind].length > 500)
        throw new IntakeError(
          "Too many related items. Ask the owner to narrow the test table.",
          503,
          "setup",
        );
    } while (cursor);
  }
  return options;
}
export function createIntakeAPI({
  env = process.env,
  build = deployment,
  identity = websiteUser,
  storeFactory = (settings) =>
    getStore({ name: settings.receiptStore, consistency: "strong" }),
  clientFactory = createNotionClient,
} = {}) {
  return async (request, context) => {
    if (!previewOnly(context, build)) return json({ error: "Not found" }, 404);
    try {
      const user = await requireUploader(identity, context, request);
      const owner = fingerprint(Buffer.from(user.id));
      const settings = intakeConfig(env, build);
      if (!settings)
        throw new IntakeError(
          "Uploads are not activated. The owner must configure a dedicated uploader connection and invite-only sign-in.",
          503,
          "setup",
        );
      const action = new URL(request.url).pathname
        .split("/")
        .filter(Boolean)
        .at(-1);
      const methods = { options: "GET", status: "GET", photo: "POST" };
      if (!methods[action]) return json({ error: "Not found" }, 404);
      if (request.method !== methods[action])
        return json({ error: "Method not allowed" }, 405, {
          Allow: methods[action],
        });
      if (
        action === "photo" &&
        request.headers.get("origin") !== new URL(request.url).origin
      )
        throw new IntakeError(
          "Upload must come from this website.",
          403,
          "origin",
        );
      if (action === "status") {
        const hash = new URL(request.url).searchParams.get("hash");
        if (!/^[a-f0-9]{64}$/.test(hash || ""))
          throw new IntakeError("Invalid photo receipt.");
        const receipt = await storeFactory(settings).get(
          idKey(settings.sources.media) + "/" + hash,
          { type: "json", consistency: "strong" },
        );
        if (!receipt || receipt.owner !== owner)
          return json({ error: "Receipt not found" }, 404);
        return json({ state: receipt.phase });
      }
      const client = restrictIntakeClient(
        clientFactory(settings.token),
        settings.sources,
      );
      if (action === "options")
        return json({
          options: await relationOptions(client, settings.sources),
          limit: TRANSFER_LIMIT,
        });
      if (
        !/^multipart\/form-data; boundary=/i.test(
          request.headers.get("content-type") || "",
        )
      )
        throw new IntakeError("Choose a photo using the upload form.", 415);
      const bytes = await readLimited(request, TRANSFER_LIMIT + 16384);
      const form = await new Response(bytes, {
        headers: { "content-type": request.headers.get("content-type") },
      }).formData();
      if (
        [...form.keys()].some((k) => !["photo", "metadata"].includes(k)) ||
        form.getAll("photo").length !== 1 ||
        form.getAll("metadata").length !== 1
      )
        throw new IntakeError("Send one photo at a time.");
      const photo = form.get("photo"),
        raw = form.get("metadata");
      if (
        !photo ||
        typeof photo.arrayBuffer !== "function" ||
        typeof raw !== "string" ||
        raw.length > 8192
      )
        throw new IntakeError("Invalid photo or batch details.");
      let metadata;
      try {
        metadata = normalizeMetadata(JSON.parse(raw));
      } catch (error) {
        if (error instanceof IntakeError) throw error;
        throw new IntakeError("Invalid batch details.");
      }
      // Relation IDs must resolve to Published pages in this mode's fixed allowed sources.
      const options = await relationOptions(client, settings.sources);
      for (const kind of ["events", "artists", "posts"])
        if (
          metadata[kind].some(
            (id) => !options[kind].some((item) => idKey(item.id) === id),
          )
        )
          throw new IntakeError(
            "A related item is unavailable. Reload the choices before uploading.",
            400,
            "relations",
          );
      return json(
        await importPhoto({
          bytes: Buffer.from(await photo.arrayBuffer()),
          filename: photo.name,
          metadata,
          source: settings.sources.media,
          client,
          receipts: storeFactory(settings),
          owner,
          destinationLabel:
            settings.mode === "active-media-drafts"
              ? "Media"
              : "isolated Media",
        }),
      );
    } catch (error) {
      const known = error instanceof IntakeError;
      return json(
        {
          error: known
            ? error.message
            : "Intake is temporarily unavailable. No automatic retry was made.",
          code: known ? error.code : "unavailable",
        },
        known ? error.status : 503,
        error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {},
      );
    }
  };
}

import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { deployment } from "./generated/deployment.mjs";
import {
  previewOnly,
  requireUploader,
  teamUser,
  intakeConfig,
  json,
} from "./media-upload-service.mjs";
import {
  IntakeError,
  PHOTO_LIMIT,
  createNotionClient,
  fingerprint,
  importPhoto,
  isID,
} from "./media-import.mjs";
import { restrictIntakeClient } from "./media-intake-policy.mjs";
export const CHUNK_SIZE = 2_000_000;
export const SESSION_TTL = 24 * 60 * 60 * 1000;
const prefix = (id) => `sessions/${id}/`;
const root = (id) => prefix(id) + "manifest";
const hashOK = (hash) => /^[a-f0-9]{64}$/.test(hash || "");
const only = (obj, keys) =>
  obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).every((k) => keys.includes(k));
async function read(request, limit) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new IntakeError("Transfer too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new IntakeError("Missing upload data.");
  let size = 0;
  const parts = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new IntakeError("Transfer too large.", 413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts);
}
async function details(request) {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") || "",
    )
  )
    throw new IntakeError("Expected upload details.", 415);
  try {
    return JSON.parse((await read(request, 2048)).toString());
  } catch (error) {
    if (error instanceof IntakeError) throw error;
    throw new IntakeError("Invalid upload details.");
  }
}
async function cleanSession(store, id, count, all = false) {
  // Exact generated keys only; no arbitrary store prefixes or production media.
  for (let index = 0; index < count; index++)
    await store.delete(prefix(id) + "chunk-" + index);
  if (all)
    for (const suffix of ["result", "lock", "manifest"])
      await store.delete(prefix(id) + suffix);
}
export async function sweepExpired(store, now = Date.now()) {
  let scanned = 0;
  for await (const page of store.list({
    prefix: "sessions/",
    paginate: true,
  })) {
    for (const blob of page.blobs) {
      if (!blob.key.endsWith("/manifest")) continue;
      const m = await store.get(blob.key, { type: "json" });
      if (
        m &&
        m.expires <= now &&
        isID(m.id) &&
        Number.isInteger(m.count) &&
        m.count <= 25
      ) {
        await cleanSession(store, m.id, m.count, true);
        if (++scanned >= 100) return; // Bound deletions; later visits continue after removed sessions.
      }
    }
  }
}
export function createChunkAPI({
  env = process.env,
  build = deployment,
  identity = teamUser,
  now = Date.now,
  storeFactory = (settings) =>
    getStore({
      name:
        settings.mode === "active-media-drafts"
          ? "off-route-gallery-upload-temp-v1"
          : "off-route-gallery-upload-test-temp-v1",
      consistency: "strong",
    }),
  receiptFactory = (settings) =>
    getStore({ name: settings.receiptStore, consistency: "strong" }),
  clientFactory = createNotionClient,
} = {}) {
  return async (request, context, { process = false } = {}) => {
    if (!previewOnly(context, build)) return json({ error: "Not found" }, 404);
    let store, manifest;
    try {
      const user = await requireUploader(identity, context);
      const owner = fingerprint(Buffer.from(user.id));
      const settings = intakeConfig(env, build);
      if (!settings)
        throw new IntakeError(
          "Uploads are not activated. The Notion connection needs owner setup.",
          503,
          "setup",
        );
      const url = new URL(request.url),
        action = process
          ? "process"
          : url.pathname.split("/").filter(Boolean).at(-1);
      const methods = {
        config: "GET",
        start: "POST",
        chunk: "PUT",
        status: "GET",
        process: "POST",
        cancel: "POST",
      };
      if (!methods[action] || (action === "process" && !process))
        return json({ error: "Not found" }, 404);
      if (request.method !== methods[action])
        return json({ error: "Method not allowed" }, 405, {
          Allow: methods[action],
        });
      if (
        request.method !== "GET" &&
        request.headers.get("origin") !== url.origin
      )
        throw new IntakeError(
          "Upload must come from this website.",
          403,
          "origin",
        );
      store = storeFactory(settings);
      if (action === "config") {
        await sweepExpired(store, now());
        return json({ chunkSize: CHUNK_SIZE, limit: PHOTO_LIMIT });
      }
      const input = ["start", "process", "cancel"].includes(action)
        ? await details(request)
        : null;
      if (action === "start") {
        if (
          !only(input, ["filename", "size", "hash"]) ||
          !hashOK(input.hash) ||
          !Number.isInteger(input.size) ||
          input.size < 1 ||
          input.size > PHOTO_LIMIT ||
          typeof input.filename !== "string" ||
          !input.filename.length ||
          input.filename.length > 180 ||
          /[\x00-\x1f\\/]/.test(input.filename)
        )
          throw new IntakeError(
            "Choose a photo up to 50 MB with a valid filename.",
          );
        const id = randomUUID(),
          count = Math.ceil(input.size / CHUNK_SIZE);
        await store.setJSON(
          root(id),
          { ...input, id, count, owner, expires: now() + SESSION_TTL },
          { onlyIfNew: true },
        );
        return json({ id, count, chunkSize: CHUNK_SIZE });
      }
      const id = input?.id || url.searchParams.get("id");
      if (!isID(id) || (input && !only(input, ["id"])))
        throw new IntakeError("Invalid upload session.");
      manifest = await store.get(root(id), { type: "json" });
      if (!manifest || manifest.owner !== owner)
        return json({ error: "Upload not found" }, 404);
      if (manifest.expires <= now()) {
        await cleanSession(store, id, manifest.count, true);
        throw new IntakeError(
          "Upload expired. Select the photo again.",
          410,
          "expired",
        );
      }
      const result = await store.get(prefix(id) + "result", { type: "json" });
      if (action === "status") {
        const lock = await store.get(prefix(id) + "lock", { type: "json" });
        return json(
          result ||
            (lock && now() - lock.at > 16 * 60 * 1000
              ? {
                  state: "review",
                  message:
                    "Processing was interrupted. Ask the owner to check the receipt before resending.",
                  code: "reconcile",
                }
              : { state: lock ? "processing" : "transferring" }),
        );
      }
      if (action === "cancel") {
        const claimed = await store.setJSON(prefix(id) + "lock", { at: now(), cancelled: true }, { onlyIfNew: true });
        if (!claimed.modified && !result)
          throw new IntakeError("Processing has started. It may still finish in Notion.", 409, "processing");
        const outcome = result || { state: "cancelled", message: "Browser upload cancelled." };
        await store.setJSON(prefix(id) + "result", outcome, { onlyIfNew: true });
        // Retain the manifest/tombstone until expiry so a late PUT cannot leave orphan chunks.
        await cleanSession(store, id, manifest.count);
        return json(outcome);
      }
      if (action === "chunk") {
        if (result || (await store.get(prefix(id) + "lock")))
          throw new IntakeError(
            "Upload is already processing.",
            409,
            "processing",
          );
        const index = Number(url.searchParams.get("index"));
        if (!Number.isInteger(index) || index < 0 || index >= manifest.count)
          throw new IntakeError("Invalid chunk number.");
        if (request.headers.get("content-type") !== "application/octet-stream")
          throw new IntakeError("Expected image bytes.", 415);
        const bytes = await read(request, CHUNK_SIZE);
        const expected = Math.min(
          CHUNK_SIZE,
          manifest.size - index * CHUNK_SIZE,
        );
        if (bytes.length !== expected)
          throw new IntakeError("Incomplete chunk. Retry this transfer.");
        const key = prefix(id) + "chunk-" + index;
        const saved = await store.set(key, bytes, { onlyIfNew: true });
        if (!saved.modified) {
          const previous = await store.get(key, { type: "arrayBuffer" });
          if (
            !previous ||
            fingerprint(Buffer.from(previous)) !== fingerprint(bytes)
          )
            throw new IntakeError("Chunk does not match this upload.", 409);
        }
        const after = await store.get(prefix(id) + "lock", { type: "json" });
        if (after?.cancelled) {
          await store.delete(key);
          throw new IntakeError("Upload cancelled.", 409, "cancelled");
        }
        return json({ received: index });
      }
      if (result) return json(result);
      // Check completeness before claiming. Chunks are immutable, so concurrent retries cannot alter them.
      const buffers = [];
      for (let i = 0; i < manifest.count; i++) {
        const data = await store.get(prefix(id) + "chunk-" + i, {
          type: "arrayBuffer",
        });
        if (!data)
          throw new IntakeError(
            "Transfer incomplete. Retry the photo.",
            409,
            "incomplete",
          );
        buffers.push(Buffer.from(data));
      }
      const bytes = Buffer.concat(buffers);
      if (
        bytes.length !== manifest.size ||
        fingerprint(bytes) !== manifest.hash
      )
        throw new IntakeError(
          "Photo integrity check failed. Select the file again.",
          400,
          "integrity",
        );
      const claimed = await store.setJSON(
        prefix(id) + "lock",
        { at: now() },
        { onlyIfNew: true },
      );
      if (!claimed.modified) return json({ state: "processing" }, 202);
      let outcome;
      try {
        outcome = await importPhoto({
          bytes,
          filename: manifest.filename,
          source: settings.sources.media,
          client: restrictIntakeClient(
            clientFactory(settings.token),
            settings.sources,
            { plainIntake: true },
          ),
          receipts: receiptFactory(settings),
          owner,
          maxBytes: PHOTO_LIMIT,
          plainIntake: true,
          destinationLabel:
            settings.mode === "active-media-drafts"
              ? "Media"
              : "isolated Media",
        });
      } catch (error) {
        outcome = {
          state: error.code === "reconcile" ? "review" : "failed",
          message:
            error instanceof IntakeError
              ? error.message
              : "Intake is temporarily unavailable. Retry this photo.",
          code: error.code || "unavailable",
        };
      }
      await store.setJSON(prefix(id) + "result", outcome, { onlyIfNew: true });
      await cleanSession(store, id, manifest.count);
      return json(outcome);
    } catch (error) {
      return json(
        {
          error:
            error instanceof IntakeError
              ? error.message
              : "Intake is temporarily unavailable. Check status before retrying.",
          code: error.code || "unavailable",
        },
        error instanceof IntakeError ? error.status : 503,
      );
    }
  };
}

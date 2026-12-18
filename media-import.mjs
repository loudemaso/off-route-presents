import { createHash } from "node:crypto";
import { basename, extname } from "node:path";
import sharp from "sharp";

export const TRANSFER_LIMIT = 3_000_000;
export const PHOTO_LIMIT = 50_000_000;
export const NOTION_PART_SIZE = 10 * 1024 * 1024;
export class IntakeError extends Error {
  constructor(message, status = 400, code = "invalid") {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const idKey = (id) =>
  String(id || "")
    .replaceAll("-", "")
    .toLowerCase();
export const isID = (id) => /^[a-f0-9]{32}$/i.test(idKey(id));
export const fingerprint = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
const types = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};
export async function inspectPhoto(
  bytes,
  filename,
  maxBytes = TRANSFER_LIMIT,
  allowedFormats = ["jpeg", "png", "webp"],
) {
  if (!bytes.length || bytes.length > maxBytes)
    throw new IntakeError(
      `Each photo must be ${maxBytes / 1_000_000} MB or smaller. Export a smaller copy; originals are never resized here.`,
      413,
    );
  if (
    typeof filename !== "string" ||
    !filename.length ||
    filename.length > 180 ||
    /[\x00-\x1f\\/]/.test(filename)
  )
    throw new IntakeError(
      "Use a filename without folders, up to 180 characters.",
    );
  try {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "warning",
      animated: false,
    });
    const info = await image.metadata();
    if (
      !types[info.format] ||
      !allowedFormats.includes(info.format) ||
      info.pages > 1 ||
      !info.width ||
      !info.height ||
      info.width > 12000 ||
      info.height > 12000
    )
      throw Error("unsupported");
    await image.stats(); // Decode bytes, rather than trusting MIME, extension or image headers alone.
    return {
      type: types[info.format],
      width: info.width,
      height: info.height,
      hash: fingerprint(bytes),
    };
  } catch {
    throw new IntakeError(
      "Choose a valid, still JPEG, PNG or WebP photo (up to 40 megapixels and 12,000 pixels per side).",
    );
  }
}
export function normalizeMetadata(value = {}) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (k) => !["events", "artists", "posts", "credit"].includes(k),
    )
  )
    throw new IntakeError("Invalid batch details.");
  const metadata = { credit: value.credit ?? "" };
  if (typeof metadata.credit !== "string" || metadata.credit.length > 500)
    throw new IntakeError("Credit must be 500 characters or fewer.");
  metadata.credit = metadata.credit.trim();
  for (const kind of ["events", "artists", "posts"]) {
    const ids = value[kind] ?? [];
    if (
      !Array.isArray(ids) ||
      ids.length > 20 ||
      ids.some((id) => typeof id !== "string" || !isID(id))
    )
      throw new IntakeError("Choose valid related items.");
    metadata[kind] = [...new Set(ids.map(idKey))].sort();
  }
  return metadata;
}
export function createNotionClient(token, fetchImpl = fetch) {
  if (!token)
    throw new IntakeError("Isolated intake is not configured.", 503, "setup");
  return async function request(
    path,
    payload,
    { form, method = payload || form ? "POST" : "GET" } = {},
  ) {
    // Page creation is deliberately never retried automatically: an ambiguous response could duplicate a Draft.
    const response = await fetchImpl("https://api.notion.com/v1/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Notion-Version": "2025-09-03",
        ...(!form && { "Content-Type": "application/json" }),
      },
      body: form || (payload ? JSON.stringify(payload) : undefined),
      signal: AbortSignal.timeout(form ? 60000 : 12000),
    });
    if (!response.ok) {
      const error = new IntakeError(
        response.status === 429
          ? "Notion is busy. Wait a moment before retrying this photo."
          : "Notion could not finish this photo. Try again or ask the site owner to check intake.",
        response.status === 429 ? 429 : 502,
        "upstream",
      );
      error.retryAfter = Math.min(
        60,
        Math.max(1, Number(response.headers.get("retry-after")) || 5),
      );
      throw error;
    }
    return response.json();
  };
}
function duplicateResult(rows, metadata) {
  const row = rows[0];
  const prior = {
    credit: (row.properties?.Credit?.rich_text ?? [])
      .map((t) => t.plain_text ?? t.text?.content ?? "")
      .join(""),
  };
  for (const kind of ["events", "artists", "posts"]) {
    const relation = row.properties?.[kind[0].toUpperCase() + kind.slice(1)];
    if (relation?.has_more)
      throw new IntakeError(
        "This duplicate has many relations. Review it in Notion before changing associations.",
        409,
        "duplicate_conflict",
      );
    prior[kind] = (relation?.relation ?? []).map((r) => idKey(r.id)).sort();
  }
  if (rows.length !== 1 || JSON.stringify(prior) !== JSON.stringify(metadata))
    throw new IntakeError(
      "Already imported with different links or credit. No details were changed; ask the owner to review the existing Media item.",
      409,
      "duplicate_conflict",
    );
  return {
    state: "duplicate",
    message: "Already imported. Existing Media item left unchanged.",
  };
}
export async function importPhoto({
  bytes,
  filename,
  metadata: input,
  source,
  client,
  receipts,
  owner = "cli",
  destinationLabel = "isolated Media",
  maxBytes = TRANSFER_LIMIT,
  allowedFormats = ["jpeg", "png", "webp"],
  plainIntake = false,
  uploadSession = null,
}) {
  const photo = await inspectPhoto(bytes, filename, maxBytes, allowedFormats);
  const metadata = normalizeMetadata(input);
  if (uploadSession && (!plainIntake || !isID(uploadSession)))
    throw new IntakeError("Invalid upload session.");
  const key = idKey(source) + "/" + (uploadSession ? "sessions/" + uploadSession : photo.hash);
  // The website imports every intentional selection. Only the CLI uses content deduplication.
  if (!uploadSession) {
    const existing = await client(`data_sources/${source}/query`, {
      filter: { property: "Import ID", rich_text: { equals: photo.hash } },
      page_size: 2,
    });
    if (existing.results.length)
      return { ...(plainIntake ? { state: "duplicate", message: "Already imported. Existing Media item left unchanged." } : duplicateResult(existing.results, metadata)), hash: photo.hash };
  }
  let claim;
  const prior = await receipts.getWithMetadata(key, {
    type: "json",
    consistency: "strong",
  });
  if (uploadSession && prior) {
    if (prior.data.owner !== owner || prior.data.hash !== photo.hash)
      throw new IntakeError("Upload receipt does not match this session.", 409, "reconcile");
    if (prior.data.phase === "draft")
      return { state: "draft", hash: photo.hash, message: "Saved as Draft." };
  }
  if (prior && prior.data.phase !== "retryable")
    throw new IntakeError(
      "This photo is in progress or awaiting reconciliation. Check its status before retrying; no second Draft was created.",
      409,
      "reconcile",
    );
  if (prior && prior.data.owner !== owner)
    throw new IntakeError(
      "This photo needs owner review before retrying.",
      409,
      "reconcile",
    );
  claim = await receipts.setJSON(
    key,
    { owner, phase: "uploading", at: new Date().toISOString(), ...(uploadSession ? { hash: photo.hash } : {}) },
    prior ? { onlyIfMatch: prior.etag } : { onlyIfNew: true },
  );
  if (!claim.modified)
    throw new IntakeError(
      "This photo is already being processed. Check its status.",
      409,
      "reconcile",
    );
  let creating = false;
  try {
    const multipart = bytes.length > 20 * 1024 * 1024;
    const parts = multipart ? Math.ceil(bytes.length / NOTION_PART_SIZE) : 1;
    const upload = await client("file_uploads", {
      mode: multipart ? "multi_part" : "single_part",
      filename,
      content_type: photo.type,
      ...(multipart ? { number_of_parts: parts } : {}),
    });
    let sent;
    for (let part = 0; part < parts; part++) {
      const form = new FormData();
      form.append(
        "file",
        new Blob(
          [
            multipart
              ? bytes.subarray(
                  part * NOTION_PART_SIZE,
                  (part + 1) * NOTION_PART_SIZE,
                )
              : bytes,
          ],
          { type: photo.type },
        ),
        filename,
      );
      if (multipart) form.append("part_number", String(part + 1));
      sent = await client(`file_uploads/${upload.id}/send`, null, { form });
    }
    if (multipart)
      sent = await client(`file_uploads/${upload.id}/complete`, {});
    if (sent.status !== "uploaded")
      throw new IntakeError(
        "Notion has not confirmed this attachment. Retry shortly.",
        502,
        "upstream",
      );
    const properties = {
      Name: {
        title: [{ text: { content: basename(filename, extname(filename)) } }],
      },
      Status: { status: { name: "Draft" } },
      "Publication Status": { select: { name: "Draft" } },
      Upload: {
        files: [
          {
            name: filename,
            type: "file_upload",
            file_upload: { id: upload.id },
          },
        ],
      },
      "Import ID": { rich_text: [{ text: { content: uploadSession ? "session:" + uploadSession : photo.hash } }] },
      Credit: {
        rich_text: metadata.credit
          ? [{ text: { content: metadata.credit } }]
          : [],
      },
    };
    for (const kind of ["events", "artists", "posts"])
      properties[kind[0].toUpperCase() + kind.slice(1)] = {
        relation: metadata[kind].map((id) => ({ id })),
      };
    if (plainIntake)
      for (const key of ["Credit", "Events", "Artists", "Posts"])
        delete properties[key];
    creating = true;
    await client("pages", {
      parent: { type: "data_source_id", data_source_id: source },
      properties,
    });
    await receipts.setJSON(key, {
      owner,
      ...(uploadSession ? { hash: photo.hash } : {}),
      phase: "draft",
      at: new Date().toISOString(),
    });
    return {
      state: "draft",
      hash: photo.hash,
      message: `Saved as Draft. Ready for review in the ${destinationLabel} table.`,
    };
  } catch (error) {
    // Retain a lock after an ambiguous create. Website sessions require review; CLI hash queries retain their existing reconciliation behavior.
    await receipts.setJSON(key, {
      owner,
      ...(uploadSession ? { hash: photo.hash } : {}),
      phase: creating ? "uncertain" : "retryable",
      at: new Date().toISOString(),
    });
    if (creating)
      throw new IntakeError(
        "Notion's response was interrupted. Check status or ask the owner to reconcile this photo before retrying.",
        409,
        "reconcile",
      );
    throw error;
  }
}

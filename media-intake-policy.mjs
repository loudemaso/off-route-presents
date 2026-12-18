import { createHash } from "node:crypto";
import { IntakeError, idKey, isID, PHOTO_LIMIT } from "./media-import.mjs";

// Verified against the existing Off Route Notion schemas. Never supplied by a browser or destination env var.
export const ACTIVE_MEDIA_SOURCES = Object.freeze({
  media: "42d27987-1128-8191-877a-000bee6a2fef",
  artists: "41d27987-1128-808d-ad88-000bf5cc8e34",
  events: "41d27987-1128-80e9-abab-000b80711202",
  posts: "41d27987-1128-8044-8361-000b549a7527",
});
export const ACTIVE_RECEIPT_STORE = "off-route-media-intake-active-drafts-v1";
const mimeTypes = ["image/jpeg", "image/png", "image/webp"];
const onlyKeys = (value, keys) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).every((key) => keys.includes(key));
const denied = () => {
  throw new IntakeError(
    "This operation is outside draft-only media intake.",
    403,
    "policy",
  );
};
export function restrictIntakeClient(
  transport,
  sources,
  { uploadSession, expectedHash } = {},
) {
  if (!isID(uploadSession) || !/^[a-f0-9]{64}$/.test(expectedHash || "")) denied();
  const uploads = new Map();
  return async (path, payload, options = {}) => {
    if (
      !onlyKeys(options, ["method", "form"]) ||
      (options.method && options.method !== "POST") ||
      (options.form && !/^file_uploads\/[a-z0-9-]+\/send$/i.test(path))
    )
      denied();
    if (path === "file_uploads") {
      if (
        !onlyKeys(payload, [
          "mode",
          "filename",
          "content_type",
          "number_of_parts",
        ]) ||
        !["single_part", "multi_part"].includes(payload.mode) ||
        (payload.mode === "multi_part"
          ? !Number.isInteger(payload.number_of_parts) ||
            payload.number_of_parts < 2 ||
            payload.number_of_parts > 10
          : payload.number_of_parts !== undefined) ||
        typeof payload.filename !== "string" ||
        !mimeTypes.includes(payload.content_type)
      )
        denied();
      const result = await transport(path, payload, options);
      uploads.set(result.id, {
        type: payload.content_type,
        parts: payload.number_of_parts || 1,
        next: 1,
        size: 0,
        digest: createHash("sha256"),
      });
      return result;
    }
    const send = /^file_uploads\/([a-z0-9-]+)\/send$/i.exec(path);
    if (send) {
      const upload = uploads.get(send[1]);
      const form = options.form;
      const file = form instanceof FormData && form.get("file");
      if (
        !upload ||
        upload.sent ||
        payload ||
        !file ||
        typeof file.arrayBuffer !== "function" ||
        file.size > 20 * 1024 * 1024 ||
        upload.size + file.size > PHOTO_LIMIT ||
        (upload.parts > 1 &&
          (form.get("part_number") !== String(upload.next) ||
            upload.next > upload.parts ||
            (upload.next < upload.parts && file.size < 5 * 1024 * 1024))) ||
        !file.size ||
        file.type !== upload.type ||
        [...form.keys()].some(
          (key) =>
            !["file", ...(upload.parts > 1 ? ["part_number"] : [])].includes(
              key,
            ),
        ) ||
        (upload.parts > 1 && form.getAll("part_number").length !== 1) ||
        form.getAll("file").length !== 1
      )
        denied();
      const bytes = Buffer.from(await file.arrayBuffer());
      const result = await transport(path, payload, options);
      upload.digest.update(bytes);
      upload.size += bytes.length;
      upload.next++;
      if (upload.parts === 1 && result.status === "uploaded") {
        upload.hash = upload.digest.digest("hex");
        upload.sent = true;
      }
      return result;
    }
    const complete = /^file_uploads\/([a-z0-9-]+)\/complete$/i.exec(path);
    if (complete) {
      const upload = uploads.get(complete[1]);
      if (
        !upload ||
        upload.sent ||
        upload.parts < 2 ||
        upload.next !== upload.parts + 1 ||
        !onlyKeys(payload, []) ||
        options.form
      )
        denied();
      const result = await transport(path, payload, options);
      if (result.status === "uploaded") {
        upload.hash = upload.digest.digest("hex");
        upload.sent = true;
      }
      return result;
    }
    if (path === "pages") {
      const p = payload?.properties;
      const file = p?.Upload?.files?.[0];
      const upload = uploads.get(file?.file_upload?.id);
      if (
        !onlyKeys(payload, ["parent", "properties"]) ||
        !onlyKeys(payload.parent, ["type", "data_source_id"]) ||
        payload.parent.type !== "data_source_id" ||
        idKey(payload.parent.data_source_id) !== idKey(sources.media) ||
        !onlyKeys(p, [
          "Name",
          "Status",
          "Publication Status",
          "Upload",
          "Import ID",
        ]) ||
        p.Status?.status?.name !== "Draft" ||
        !onlyKeys(p["Publication Status"],["select"]) ||
        !onlyKeys(p["Publication Status"].select,["name"]) ||
        p["Publication Status"].select.name !== "Draft" ||
        !onlyKeys(p.Status, ["status"]) ||
        !onlyKeys(p.Status.status, ["name"]) ||
        !Array.isArray(p.Name?.title) ||
        !upload?.sent ||
        upload.claimed ||
        p.Upload.files.length !== 1 ||
        file.type !== "file_upload" ||
        p["Import ID"]?.rich_text?.[0]?.text?.content !== ("session:" + uploadSession) ||
        upload.hash !== expectedHash
      )
        denied();
      upload.claimed = true;
      return transport(path, payload, options);
    }
    denied(); // No record updates/deletes, publishing, schema changes, arbitrary files or other endpoints.
  };
}

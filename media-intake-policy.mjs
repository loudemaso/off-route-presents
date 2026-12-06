import {
  IntakeError,
  idKey,
  isID,
  fingerprint,
  TRANSFER_LIMIT,
} from "./media-import.mjs";

// Verified against the existing Off Route Notion schemas. Never supplied by a browser or destination env var.
export const ACTIVE_MEDIA_SOURCES = Object.freeze({
  media: "42d27987-1128-8191-877a-000bee6a2fef",
  artists: "41d27987-1128-808d-ad88-000bf5cc8e34",
  events: "41d27987-1128-80e9-abab-000b80711202",
  posts: "41d27987-1128-8044-8361-000b549a7527",
});
export const ACTIVE_RECEIPT_STORE = "off-route-media-intake-active-drafts-v1";
const kinds = ["events", "artists", "posts"];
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
export function restrictIntakeClient(transport, sources) {
  const uploads = new Map();
  const related = Object.fromEntries(kinds.map((kind) => [kind, new Set()]));
  return async (path, payload, options = {}) => {
    if (
      !onlyKeys(options, ["method", "form"]) ||
      (options.method && options.method !== "POST") ||
      (options.form && !/^file_uploads\/[a-z0-9-]+\/send$/i.test(path))
    )
      denied();
    const query = /^data_sources\/([a-f0-9-]+)\/query$/i.exec(path);
    if (query) {
      const source = idKey(query[1]);
      const kind = kinds.find((k) => source === idKey(sources[k]));
      const filter = payload?.filter;
      if (
        !onlyKeys(payload, ["filter", "page_size", "start_cursor"]) ||
        !Number.isInteger(payload.page_size) ||
        payload.page_size < 1 ||
        payload.page_size > 100 ||
        (payload.start_cursor &&
          (typeof payload.start_cursor !== "string" ||
            payload.start_cursor.length > 200))
      )
        denied();
      if (source === idKey(sources.media)) {
        if (
          !onlyKeys(filter, ["property", "rich_text"]) ||
          filter.property !== "Import ID" ||
          !onlyKeys(filter.rich_text, ["equals"]) ||
          !/^[a-f0-9]{64}$/.test(filter.rich_text.equals || "")
        )
          denied();
      } else if (
        !kind ||
        !onlyKeys(filter, ["property", "status"]) ||
        filter.property !== "Status" ||
        !onlyKeys(filter.status, ["equals"]) ||
        filter.status.equals !== "Published"
      )
        denied();
      const result = await transport(path, payload, options);
      if (kind)
        for (const row of result.results ?? [])
          if (
            isID(row.id) &&
            !row.archived &&
            !row.in_trash &&
            row.properties?.Status?.status?.name === "Published" &&
            idKey(row.parent?.data_source_id) === source
          )
            related[kind].add(idKey(row.id));
      return result;
    }
    if (path === "file_uploads") {
      if (
        !onlyKeys(payload, ["mode", "filename", "content_type"]) ||
        payload.mode !== "single_part" ||
        typeof payload.filename !== "string" ||
        !mimeTypes.includes(payload.content_type)
      )
        denied();
      const result = await transport(path, payload, options);
      uploads.set(result.id, { type: payload.content_type });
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
        file.size > TRANSFER_LIMIT ||
        !file.size ||
        file.type !== upload.type ||
        [...form.keys()].some((key) => key !== "file") ||
        form.getAll("file").length !== 1
      )
        denied();
      const hash = fingerprint(Buffer.from(await file.arrayBuffer()));
      const result = await transport(path, payload, options);
      if (result.status === "uploaded") {
        upload.hash = hash;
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
          "Upload",
          "Import ID",
          "Credit",
          "Events",
          "Artists",
          "Posts",
        ]) ||
        p.Status?.status?.name !== "Draft" ||
        !onlyKeys(p.Status, ["status"]) ||
        !onlyKeys(p.Status.status, ["name"]) ||
        !Array.isArray(p.Name?.title) ||
        !upload?.sent ||
        upload.claimed ||
        p.Upload.files.length !== 1 ||
        file.type !== "file_upload" ||
        p["Import ID"]?.rich_text?.[0]?.text?.content !== upload.hash
      )
        denied();
      for (const kind of kinds) {
        const relation = p[kind[0].toUpperCase() + kind.slice(1)]?.relation;
        if (
          !Array.isArray(relation) ||
          relation.length > 20 ||
          relation.some(
            (row) =>
              !onlyKeys(row, ["id"]) || !related[kind].has(idKey(row.id)),
          )
        )
          denied();
      }
      upload.claimed = true;
      return transport(path, payload, options);
    }
    denied(); // No record updates/deletes, publishing, schema changes, arbitrary files or other endpoints.
  };
}

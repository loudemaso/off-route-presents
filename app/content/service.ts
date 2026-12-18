import { instances, type InstanceId } from "../fields.ts";
import { publishedContent } from "./published.ts";
import clean from "sanitize-html";
import { externalize, imageResponse, maintainImages } from "./media.ts";
import {
  compoundValue,
  fieldKeys,
  isLocked,
  scopeId,
  validKey,
  validDestination,
  fields,
  type Key,
} from "../fields.ts";
import {
  publicWorkspace,
  catalogState,
  create,
  invitation,
  read,
  write,
  migrateImages,
} from "../api/preview/store.ts";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function validated(
  id: string,
  k: Key,
  v: unknown,
  original: string,
  current: string,
) {
  if (typeof v !== "string" || !v.trim() || v.length > fields[k].max)
    return null;
  const kind = fields[k].kind;
  if (kind === "link" || kind === "picture") {
    const value = compoundValue(k, v, original);
    if (!value || kind === "link") return value;
    const picture = JSON.parse(value);
    if (picture.src.startsWith("data:")) return externalize(id, picture);
    // A metadata edit can reuse only the current asset or the registered original.
    if (
      picture.src !== JSON.parse(original).src &&
      picture.src !== JSON.parse(current).src
    )
      return null;
    return value;
  }
  if (fields[k].multiline) return v.trim().replace(/\r\n?/g, "\n");
  if (!fields[k].rich) return v.trim().replace(/[\r\n]+/g, " ");
  return paragraphCopy(v, current);
}
// Paragraphs can change and existing inline emphasis can survive a copy edit.
// No write may introduce additional styled spans or links, even from old clients.
function paragraphCopy(value: string, current: string) {
  const safe = (html: string) =>
    clean(html, {
      allowedTags: ["p", "strong", "em", "b", "i", "u", "s", "br", "a"],
      allowedAttributes: { a: ["href"] },
      allowedSchemes: ["https", "http", "mailto", "tel"],
      allowProtocolRelative: false,
      transformTags: {
        a: (tag, attrs) => ({
          tagName: tag,
          attribs:
            attrs.href && validDestination(attrs.href)
              ? { href: attrs.href }
              : ({} as Record<string, string>),
        }),
      },
    });
  const html = safe(value);
  const marks = (v: string) =>
    Array.from(v.matchAll(/<(strong|em|b|i|u|s|a)(?=[ >])/g), (m) =>
      m[1] === "b" ? "strong" : m[1] === "i" ? "em" : m[1],
    );
  const previous = marks(safe(current));
  for (const mark of marks(html)) {
    const index = previous.indexOf(mark);
    if (index < 0) return null;
    previous.splice(index, 1);
  }
  return clean(html, { allowedTags: [], allowedAttributes: {} })
    .replaceAll("&nbsp;", " ")
    .trim()
    ? html
    : null;
}
// The only writable provider is the registered site-owned catalog. The
// published Notion adapter supplies read-only content to Server Components.
export async function sharedFields(
  input: Record<string, unknown>,
  role: "admin" | "editor",
) {
  if (!["read", "save", "lock", "media"].includes(String(input.action)))
    return reply({ error: "Unavailable operation" }, 403);
  return preview(
    { ...input, id: publicWorkspace, token: publicWorkspace },
    role,
  );
}
async function preview(
  b: Record<string, unknown>,
  verifiedRole?: "admin" | "editor",
) {
  const requested = b.keys ?? fieldKeys;
  if (
    typeof b.action !== "string" ||
    !Array.isArray(requested) ||
    requested.length > fieldKeys.length ||
    !requested.every(validKey)
  )
    return reply({ error: "Invalid Field selection" }, 400);
  const keys = [...new Set<Key>(requested)];
  if (
    ![
      "catalog",
      "create",
      "read",
      "save",
      "lock",
      "reset",
      "media",
      "migrate",
      "maintain",
    ].includes(String(b.action))
  )
    return reply({ error: "Unknown operation" }, 400);

  if (b.action === "catalog") return reply({ state: await catalogState(keys) });
  if (b.action === "create") return reply(await create(keys));
  if (
    typeof b.id !== "string" ||
    !uuid.test(b.id) ||
    typeof b.token !== "string" ||
    !uuid.test(b.token)
  )
    return reply({ error: "Sign in to a preview" }, 401);
  const single =
    b.action === "save" || b.action === "lock" || b.action === "media";
  if (single && !validKey(b.key)) return reply({ error: "Unknown field" }, 400);
  const selected = single
    ? [b.key as Key]
    : b.action === "migrate" || b.action === "maintain"
      ? []
      : keys;
  // Replay only the requested field operation against the latest row. A
  // concurrent lock or a write to another key must survive every retry.
  for (let attempt = 0; attempt < 8; attempt++) {
    const knownRevision =
      b.action === "read" &&
      typeof b.knownRevision === "number" &&
      Number.isSafeInteger(b.knownRevision)
        ? b.knownRevision
        : -1;
    const entry = await read(
      b.id,
      b.token,
      selected,
      knownRevision,
      verifiedRole,
    );
    if (!entry) return reply({ error: "Workspace unavailable" }, 404);
    const { state: row, admin } = entry;
    if (!entry.authorized) return reply({ error: "No access" }, 403);
    if (!row) return reply({ unchanged: true });
    if (b.action === "read")
      return reply({
        admin,
        state: row,
        ...(admin && !verifiedRole ? { editor: invitation(b.token) } : {}),
      });
    if (b.action === "maintain")
      return admin
        ? reply({ removed: await maintainImages(b.id) })
        : reply({ error: "Owner only" }, 403);
    if (b.action === "migrate") return reply(await migrateImages(b.id));
    const key = b.key as Key;
    if (b.action === "media") {
      if (
        fields[key].kind !== "picture" ||
        typeof b.src !== "string" ||
        !b.src.startsWith("media:") ||
        JSON.parse(row.edits[key] ?? "{}").src !== b.src
      )
        return reply({ error: "Image unavailable" }, 404);
      return imageResponse(b.id, b.src);
    }
    if (
      b.scope !== undefined &&
      (b.action !== "lock" || (b.scope !== "type" && b.scope !== "instance"))
    )
      return reply({ error: "Invalid lock scope" }, 400);
    // Only derive identifiers from our server registry, never client-supplied IDs.
    const group =
      b.scope === "type" || b.scope === "instance"
        ? scopeId(key, b.scope)
        : null;
    if (!admin && (b.action !== "save" || isLocked(row, key)))
      return reply(
        {
          error: "This field is locked. Your draft is still here.",
          ...(single ? { patch: patch(row, key) } : {}),
        },
        403,
      );
    if (b.action === "reset" && b.revision !== row.revision)
      return reply(
        {
          error: "Preview changed. Check the latest version before saving.",
          state: row,
        },
        409,
      );
    if (b.action === "reset") {
      row.edits = {};
      row.locks = { ...(await catalogState(keys)).locks };
      row.groups = {};
    } else if (b.action === "lock" && typeof b.locked === "boolean") {
      if (!group) row.locks[key] = b.locked;
      else if (b.locked) row.groups[group] = true;
      else delete row.groups[group];
    } else if (b.action === "save") {
      const value = await validated(
        b.id,
        key,
        b.value,
        row.defaults[key]!,
        row.edits[key] ?? row.defaults[key]!,
      );
      if (!value)
        return reply(
          { error: "Enter valid content within the length limit." },
          400,
        );
      if (value === row.defaults[key]) delete row.edits[key];
      else row.edits[key] = value;
    } else return reply({ error: "Unknown operation" }, 400);
    if (
      await write(
        b.id,
        row,
        b.action === "reset" ? null : key,
        admin,
        b.action,
        group,
      )
    ) {
      row.revision++;
      return b.action === "reset"
        ? reply({ state: row })
        : reply({ patch: patch(row, key) });
    }
  }
  return reply(
    { error: "Site is busy. Your draft is still here. Try saving again." },
    503,
  );
}

// A patch includes effective parent policies so a stale client can never
// accidentally clear an inherited lock by replacing just one Field.
function patch(state: import("../fields").State, key: Key) {
  return {
    key,
    revision: state.revision,
    edit: state.edits[key] ?? null,
    locked: state.locks[key] ?? null,
    groups: state.groups,
  };
}

// Server-facing facade. Components bind a stable ID. A page can also read
// the published catalog, which deliberately offers no mutating operation.
export const contentService = {
  component<I extends InstanceId>(id: I) {
    return instances[id];
  },
  published: publishedContent,
  preview,
};

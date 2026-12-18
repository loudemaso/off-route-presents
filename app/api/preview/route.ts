import clean from "sanitize-html";
import { imageSize } from "image-size";
import {
  compoundValue,
  pictureLimit,
  isLocked,
  scopeId,
  validKey,
  fields,
  type Key,
} from "../../fields";
import { catalogState, create, invitation, read, write } from "./store";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function validated(k: Key, v: unknown) {
  if (typeof v !== "string" || !v.trim() || v.length > fields[k].max)
    return null;
  const kind = fields[k].kind;
  if (kind === "link" || kind === "picture") {
    const value = compoundValue(k, v);
    if (!value || kind === "link") return value;
    const { src } = JSON.parse(value);
    if (src.startsWith("data:")) {
      try {
        const data = Buffer.from(src.split(",")[1], "base64");
        const { width, height, type } = imageSize(data);
        if (
          !type ||
          !["webp", "jpg", "png"].includes(type) ||
          !src.startsWith(
            "data:image/" + (type === "jpg" ? "jpeg" : type) + ";",
          ) ||
          !width ||
          !height ||
          Math.max(width, height) > 1440
        )
          return null;
      } catch {
        return null;
      }
    }
    return value;
  }
  if (k === "footer.brand.tagline") return v.trim().replace(/\r\n?/g, "\n");
  if (!fields[k].rich) return v.trim().replace(/[\r\n]+/g, " ");
  const html = clean(v, {
    allowedTags: ["p", "strong", "em", "b", "i", "u", "s", "br", "a"],
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ["https", "http", "mailto"],
    allowProtocolRelative: false,
  });
  return clean(html, { allowedTags: [], allowedAttributes: {} })
    .replaceAll("&nbsp;", " ")
    .trim()
    ? html
    : null;
}
export async function POST(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({ error: "Invalid request" }, 403);
  const body = await req.text();
  if (body.length > pictureLimit + 2000)
    return reply({ error: "Too long" }, 413);
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }
  if (!b || typeof b !== "object")
    return reply({ error: "Invalid request" }, 400);
  try {
    if (
      body.length > 16000 &&
      !(
        b.action === "save" &&
        validKey(b.key) &&
        fields[b.key as Key].kind === "picture"
      )
    )
      return reply({ error: "Too long" }, 413);
    return await handle(b);
  } catch {
    return reply({ error: "Preview storage unavailable. Try again." }, 503);
  }
}

async function handle(b: Record<string, unknown>) {
  if (b.action === "catalog") return reply({ state: await catalogState() });
  if (b.action === "create") return reply(await create());
  if (
    typeof b.id !== "string" ||
    !uuid.test(b.id) ||
    typeof b.token !== "string" ||
    !uuid.test(b.token)
  )
    return reply({ error: "Sign in to a preview" }, 401);
  // Replay only the requested field operation against the latest row. A
  // concurrent lock or a write to another key must survive every retry.
  for (let attempt = 0; attempt < 8; attempt++) {
    const knownRevision =
      b.action === "read" &&
      typeof b.knownRevision === "number" &&
      Number.isSafeInteger(b.knownRevision)
        ? b.knownRevision
        : -1;
    const entry = await read(b.id, b.token, knownRevision);
    if (!entry) return reply({ error: "Preview expired" }, 404);
    const { state: row, admin } = entry;
    if (!entry.authorized) return reply({ error: "No access" }, 403);
    if (!row) return reply({ unchanged: true });
    if (b.action === "read")
      return reply({
        admin,
        state: row,
        ...(admin ? { editor: invitation(b.token) } : {}),
      });
    if (b.action !== "reset" && !validKey(b.key))
      return reply({ error: "Unknown field" }, 400);
    const key = b.key as Key;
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
          state: row,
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
      row.locks = { ...(await catalogState()).locks };
      row.groups = {};
    } else if (b.action === "lock" && typeof b.locked === "boolean") {
      if (!group) row.locks[key] = b.locked;
      else if (b.locked) row.groups[group] = true;
      else delete row.groups[group];
    } else if (b.action === "save") {
      const value = validated(key, b.value);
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
      return reply({ state: row });
    }
  }
  return reply(
    { error: "Preview is busy. Your draft is still here. Try saving again." },
    503,
  );
}

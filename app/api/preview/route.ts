import clean from "sanitize-html";
import { base, validKey, fields, type Key } from "../../fields";
import { create, invitation, read, write } from "./store";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function validated(k: Key, v: unknown) {
  if (typeof v !== "string" || !v.trim() || v.length > fields[k].max)
    return null;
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
  if (body.length > 16000) return reply({ error: "Too long" }, 413);
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }
  if (!b || typeof b !== "object")
    return reply({ error: "Invalid request" }, 400);
  try {
    return await handle(b);
  } catch {
    return reply({ error: "Preview storage unavailable. Try again." }, 503);
  }
}

async function handle(b: Record<string, unknown>) {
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
    const entry = await read(b.id, b.token);
    if (!entry) return reply({ error: "Preview expired" }, 404);
    const { state: row, admin } = entry;
    if (!entry.authorized) return reply({ error: "No access" }, 403);
    if (b.action === "read")
      return reply({
        admin,
        state: row,
        ...(admin ? { editor: invitation(b.token) } : {}),
      });
    if (b.action !== "reset" && !validKey(b.key))
      return reply({ error: "Unknown field" }, 400);
    const key = b.key as Key;
    if (!admin && (b.action !== "save" || row.locks[key]))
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
      row.locks = { ...base.locks };
    } else if (b.action === "lock" && typeof b.locked === "boolean")
      row.locks[key] = b.locked;
    else if (b.action === "save") {
      const value = validated(key, b.value);
      if (!value)
        return reply(
          { error: "Enter valid content within the length limit." },
          400,
        );
      if (value === fields[key].value) delete row.edits[key];
      else row.edits[key] = value;
    } else return reply({ error: "Unknown operation" }, 400);
    if (await write(b.id, row, b.action === "reset" ? null : key, admin)) {
      row.revision++;
      return reply({ state: row });
    }
  }
  return reply(
    { error: "Preview is busy. Your draft is still here. Try saving again." },
    503,
  );
}

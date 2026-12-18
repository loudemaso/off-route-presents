import { getDeployStore } from "@netlify/blobs";
import clean from "sanitize-html";
import {
  base,
  validKey,
  rich,
  limit,
  type Key,
  type State,
} from "../../fields";
import { randomUUID } from "node:crypto";

type Row = State & { owner: string; editor: string };
const memory = new Map<string, Row>();
// Deploy-scoped storage only. No site store, content publisher or Identity mutations.
function storage() {
  if (process.env.LAB_DEPLOY === "local" && !process.env.NETLIFY)
    return {
      async read(id: string) {
        const data = memory.get(id);
        return data
          ? { data: structuredClone(data), etag: String(data.revision) }
          : null;
      },
      async write(id: string, data: Row, etag?: string) {
        if (
          (memory.has(id) ? String(memory.get(id)!.revision) : undefined) !==
          etag
        )
          return false;
        memory.set(id, data);
        return true;
      },
    };
  if (
    !process.env.LAB_DEPLOY ||
    process.env.LAB_DEPLOY === "local" ||
    process.env.CONTEXT === "production"
  )
    throw Error("No preview");
  const db = getDeployStore({
    name: "homepage-lab-v1",
    deployID: process.env.LAB_DEPLOY,
    consistency: "strong",
  });
  return {
    async read(id: string) {
      return (await db.getWithMetadata(id, { type: "json" })) as {
        data: Row;
        etag: string;
      } | null;
    },
    async write(id: string, data: Row, etag?: string) {
      return (
        await db.setJSON(
          id,
          data,
          etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
        )
      ).modified;
    },
  };
}
const uuid = /^[a-f0-9-]{36}$/;
const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function visible({ revision, edits, locks }: Row) {
  return { revision, edits, locks };
}
function validated(k: Key, v: unknown) {
  if (typeof v !== "string" || !v.trim() || v.length > limit(k)) return null;
  if (k === "banner")
    return /^https:\/\/off-route-presents\.netlify\.app\/content-images\/[a-f0-9]{24}\.(jpg|jpeg|png|webp|avif|gif)$/.test(
      v,
    )
      ? v
      : null;
  if (!rich(k)) return v.trim().replace(/[\r\n]+/g, " ");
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
  const db = storage();
  if (b.action === "create") {
    const id = randomUUID(),
      row = { ...base, owner: randomUUID(), editor: randomUUID() };
    if (!(await db.write(id, row))) return reply({ error: "Try again" }, 409);
    return reply({
      id,
      token: row.owner,
      editor: row.editor,
      state: visible(row),
      admin: true,
    });
  }
  if (
    typeof b.id !== "string" ||
    !uuid.test(b.id) ||
    typeof b.token !== "string" ||
    !uuid.test(b.token)
  )
    return reply({ error: "Sign in to a preview" }, 401);
  const entry = await db.read(b.id);
  if (!entry) return reply({ error: "Preview expired" }, 404);
  const { data: row, etag } = entry;
  const admin = row.owner === b.token;
  if (!admin && row.editor !== b.token)
    return reply({ error: "No access" }, 403);
  if (b.action === "read")
    return reply({
      admin,
      state: visible(row),
      ...(admin ? { editor: row.editor } : {}),
    });
  const key: Key = b.key;
  if (!admin && (b.action !== "save" || row.locks[key]))
    return reply(
      {
        error: "This field is locked. Your draft is still here.",
        state: visible(row),
      },
      403,
    );
  if (b.revision !== row.revision)
    return reply(
      {
        error: "Preview changed. Check the latest version before saving.",
        state: visible(row),
      },
      409,
    );
  if (b.action === "reset") {
    row.edits = {};
    row.locks = { ...base.locks };
  } else if (typeof key !== "string" || !validKey(key))
    return reply({ error: "Unknown field" }, 400);
  else if (b.action === "lock" && typeof b.locked === "boolean")
    row.locks[key] = b.locked;
  else if (b.action === "save") {
    const value = validated(key, b.value);
    if (!value)
      return reply(
        { error: "Enter valid content within the length limit." },
        400,
      );
    row.edits[key] = value;
  } else return reply({ error: "Unknown operation" }, 400);
  row.revision++;
  if (!(await db.write(b.id, row, etag)))
    return reply({ error: "Another edit arrived. Refresh your preview." }, 409);
  return reply({ state: visible(row) });
}

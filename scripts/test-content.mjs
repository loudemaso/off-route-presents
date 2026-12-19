// Exercise the real storage adapters with disposable, isolated local services.
import { NetlifyDB } from "@netlify/database-dev";
import { BlobsServer } from "@netlify/blobs/server";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createFieldStore } from "../app/content/field-store.ts";
import { applyPatch } from "../app/content/client.ts";
import { base, site, fields } from "../app/fields.ts";
if (process.env.NETLIFY || process.env.CONTEXT === "production")
  throw Error("Local tests only");
const db = new NetlifyDB();
const directory = await mkdtemp(join(tmpdir(), "off-route-images-"));
const token = crypto.randomUUID();
const server = new BlobsServer({ directory, token, logger: () => {} });
try {
  const dbURL = await db.start();
  const { port } = await server.start();
  Object.assign(process.env, {
    APP_DEPLOY: "local",
    SITE_MODE: "dev",
    LOCAL_BLOBS_PORT: String(port),
    LOCAL_BLOBS_TOKEN: token,
    NETLIFY_DB_URL: dbURL,
    NETLIFY_DB_DRIVER: "server",
  });
  await db.applyMigrations("netlify/database/migrations");
  const { sharedFields } = await import("../app/content/service.ts");
  const { publicWorkspace: id } = await import("../app/content/store.ts");
  const api = async (body) => {
    const r = await sharedFields(body, "admin");
    assert.equal(r.status, 200);
    return r.json();
  };
  const key = "homepage.founder.photo",
    headline = "homepage.hero.title";
  await api({ action: "read", keys: [headline] });
  for (const action of ["create", "reset", "migrate", "maintain"])
    assert.equal((await sharedFields({ action }, "admin")).status, 403);
  const paragraph = "homepage.about.body";
  const existing =
    '<p>Meet <strong>Brie</strong> at <a href="/events/">the show</a></p>';
  await db.query(
    "INSERT INTO content_fields(site_id,workspace_id,field_key,value,locked,updated_by) VALUES ($1,$2,$3,$4,false,'editor')",
    [site, id, paragraph, existing],
  );
  const updated = existing
    .replace("Brie", "the team")
    .replace("/events/", "/artists/");
  const edit = {
    action: "save",
    key: paragraph,
    value: updated,
  };
  assert.equal((await api(edit)).patch.edit, updated);
  assert.equal(
    (
      await sharedFields(
        {
          ...edit,
          value: updated + '<p><a href="/contact/">More</a></p>',
        },
        "admin",
      )
    ).status,
    400,
  );
  console.log(
    "Existing emphasis, link destination edits and rejection of new links passed",
  );
  const bytes = await readFile("Resources/Brand/lou-demaso.webp");
  const legacy = JSON.stringify({
    src: "data:image/webp;base64," + bytes.toString("base64"),
    alt: "Previously uploaded",
    credit: "Original credit",
  });
  await api({ action: "save", key, value: legacy });
  const { state } = await api({ action: "read", keys: [key] });
  const photo = JSON.parse(state.edits[key]);
  assert.match(photo.src, /^media:[a-f0-9]{64}$/);
  const result = await sharedFields(
    { action: "media", key, src: photo.src },
    "editor",
  );
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  const { environments } = await import("../environments.mjs");
  const live = await db.query(
    "SELECT count(*) AS count FROM content_fields WHERE workspace_id=$1",
    [environments.live.workspace],
  );
  assert.equal(Number(live.rows[0].count), 0);
  await db.query(
    "UPDATE site_fields SET default_value='Registered original',max_length=1 WHERE site_id=$1 and field_key=$2",
    [site, headline],
  );
  const read = await api({ action: "read", keys: [headline] });
  assert.equal(read.state.defaults[headline], "Registered original");
  let last = await api({
    action: "save",
    key: headline,
    value: "Edited",
  });
  assert.equal(last.patch.edit, "Edited");
  assert.equal(
    (
      await api({
        action: "save",
        key: headline,
        value: "Registered original",
      })
    ).patch.edit,
    null,
  );
  const store = createFieldStore();
  let first = 0,
    second = 0;
  const unsub = store.subscribe(headline, () => first++);
  store.subscribe(key, () => second++);
  const controls = {
    active: headline,
    selected: headline,
    occurrence: "a",
    previewValue: "",
    state: base,
    editing: true,
    busy: false,
    admin: true,
  };
  store.update(controls);
  const sibling = store.get(key);
  first = second = 0;
  for (let i = 1; i <= 20; i++)
    store.update({ ...controls, previewValue: "x".repeat(i) });
  assert.equal(first, 20);
  assert.equal(second, 0);
  assert.equal(store.get(key), sibling);
  unsub();
  assert.deepEqual(store.scope(), [key]);
  const merged = applyPatch(state, last.patch);
  assert.equal(merged.edits[key], state.edits[key]);
  assert.equal(
    applyPatch(merged, { ...last.patch, revision: 0, edit: "late" }),
    merged,
  );
  console.log(
    "Passed database-owned defaults, typed validation, scoped patch merge and 20 keystrokes with zero sibling notifications",
  );
  for (const [name, field] of Object.entries(fields)) {
    if (field.kind === "picture")
      await api({ action: "save", key: name, value: legacy });
  }
  const save = await api({
    action: "save",
    key: headline,
    value: "After",
  });
  assert.ok(JSON.stringify(save).length < 200);
  const history = (
    await db.query("SELECT value FROM content_history WHERE workspace_id=$1", [
      id,
    ])
  ).rows;
  assert.ok(!JSON.stringify(history).includes("data:image/"));
  console.log(
    "Six uploaded images. Headline save response:",
    Buffer.byteLength(JSON.stringify(save)),
    "bytes",
  );
} finally {
  const { disconnect } = await import("../app/content/database.ts");
  await disconnect();
  await Promise.all([db.stop(), server.stop()]);
  await rm(directory, { recursive: true, force: true });
}

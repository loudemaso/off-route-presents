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
    LAB_DEPLOY: "local",
    LAB_BLOBS_PORT: String(port),
    LAB_BLOBS_TOKEN: token,
    NETLIFY_DB_URL: dbURL,
    NETLIFY_DB_DRIVER: "server",
  });
  await db.applyMigrations("netlify/database/migrations");
  const { contentService } = await import("../app/content/service.ts");
  const api = async (body) => {
    const r = await contentService.preview(body);
    assert.equal(r.status, 200);
    return r.json();
  };
  const key = "homepage.founder.photo",
    headline = "homepage.hero.title";
  const { id, token: owner } = await api({ action: "create", keys: [] });
  const auth = { id, token: owner };
  const copy = await api({ action: "create", keys: [] });
  const paragraph = "homepage.about.body";
  const existing =
    '<p>Meet <strong>Brie</strong> at <a href="/events/">the show</a></p>';
  await db.query(
    "INSERT INTO content_fields(site_id,workspace_id,field_key,value,locked,updated_by) VALUES ($1,$2,$3,$4,false,'editor')",
    [site, copy.id, paragraph, existing],
  );
  const updated = existing
    .replace("Brie", "the team")
    .replace("/events/", "/artists/");
  const edit = {
    id: copy.id,
    token: copy.token,
    action: "save",
    key: paragraph,
    value: updated,
  };
  assert.equal((await api(edit)).patch.edit, updated);
  assert.equal(
    (
      await contentService.preview({
        ...edit,
        value: updated + '<p><a href="/contact/">More</a></p>',
      })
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
  await db.query(
    "INSERT INTO content_fields(site_id,workspace_id,field_key,value,locked,updated_by) VALUES ($1,$2,$3,$4,true,'editor')",
    [site, id, key, legacy],
  );
  await db.query(
    "INSERT INTO content_history(site_id,workspace_id,revision,subject,action,value,actor) VALUES ($1,$2,0,$3,'baseline',$4,'editor')",
    [site, id, key, legacy],
  );
  const getPhoto = async () =>
    (await api({ ...auth, action: "read", keys: [key] })).state;
  process.env.LAB_BLOBS_TOKEN = "invalid";
  await assert.rejects(api({ ...auth, action: "migrate" }));
  assert.equal((await getPhoto()).edits[key], legacy);
  process.env.LAB_BLOBS_TOKEN = token;
  assert.equal((await api({ ...auth, action: "migrate" })).changed, true);
  assert.equal((await api({ ...auth, action: "migrate" })).changed, false);
  const state = await getPhoto(),
    photo = JSON.parse(state.edits[key]);
  assert.equal(state.revision, 0);
  assert.equal(state.locks[key], true);
  assert.equal(photo.credit, "Original credit");
  assert.match(photo.src, /^media:[a-f0-9]{64}$/);
  const old = await db.query(
    "SELECT value FROM content_history WHERE workspace_id=$1",
    [id],
  );
  assert.equal(old.rows[0].value, state.edits[key]);
  const response = await contentService.preview({
    ...auth,
    action: "media",
    key,
    src: photo.src,
  });
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const { getStore } = await import("@netlify/blobs");
  const assets = getStore({
    name: "off-route-react-refactor-images-v1",
    siteID: "local",
    token,
    apiURL: "http://127.0.0.1:" + port,
    consistency: "strong",
  });
  const lost = "a".repeat(64),
    active = "b".repeat(64),
    retried = "c".repeat(64);
  const { reserve } = await import("../app/content/lifecycle.ts");
  const other = await api({ action: "create", keys: [] });
  for (const hash of [lost, active, retried])
    await assets.set(id + "-" + hash, "object");
  await assets.set(other.id + "-" + lost, "unrelated");
  const clean = { ...auth, action: "maintain" };
  assert.equal(
    (await contentService.preview({ ...clean, token: other.editor })).status,
    403,
  );
  assert.equal(
    (
      await contentService.preview({
        ...clean,
        token: (await api({ ...auth, action: "read" })).editor,
      })
    ).status,
    403,
  );
  assert.equal((await api(clean)).removed, 0);
  assert.equal(await assets.get(id + "-" + lost), "object");
  await db.query(
    "UPDATE content_fields SET value=$1 WHERE workspace_id=$2 AND field_key=$3",
    [JSON.stringify({ ...photo, src: "media:" + active }), id, key],
  );
  await db.query(
    "UPDATE preview_media SET protect_until=now()-interval '1 minute' WHERE workspace_id=$1",
    [id],
  );
  await db.query(
    "UPDATE preview_media_scans SET scanned_at=now()-interval '2 days' WHERE workspace_id=$1",
    [id],
  );
  await reserve(id, retried);
  assert.equal((await api(clean)).removed, 1);
  assert.equal(await assets.get(id + "-" + lost), null);
  assert.equal(await assets.get(id + "-" + active), "object");
  assert.equal(await assets.get(id + "-" + retried), "object");
  assert.equal(await assets.get(other.id + "-" + lost), "unrelated");
  assert.ok(
    await assets.get(id + "-" + photo.src.slice(6), { type: "arrayBuffer" }),
  );
  await db.query(
    "UPDATE preview_media SET claim=$1 WHERE workspace_id=$2 AND digest=$3",
    [crypto.randomUUID(), id, retried],
  );
  await assert.rejects(reserve(id, retried), /maintenance/);
  console.log(
    "Passed private delivery, cleanup grace, active, historical, retry, in-flight and cross-workspace protections",
  );
  console.log(
    "Passed verified transfer, outage recovery, history, idempotency, image bytes and permissions",
  );
  await db.query(
    "UPDATE site_fields SET default_value='Registered original',max_length=1 WHERE site_id=$1 and field_key=$2",
    [site, headline],
  );
  const read = await api({ ...auth, action: "read", keys: [headline] });
  assert.equal(read.state.defaults[headline], "Registered original");
  let last = await api({
    ...auth,
    action: "save",
    key: headline,
    value: "Edited",
  });
  assert.equal(last.patch.edit, "Edited");
  assert.equal(
    (
      await api({
        ...auth,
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
      await api({ ...auth, action: "save", key: name, value: legacy });
  }
  const save = await api({
    ...auth,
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
  const { disconnect } = await import("../app/api/preview/store.ts");
  await disconnect();
  await Promise.all([db.stop(), server.stop()]);
  await rm(directory, { recursive: true, force: true });
}

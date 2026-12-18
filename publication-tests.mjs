// No live requests. Use real publisher, write policy, schema planner and handlers.
import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import sharp from "sharp";
import publish, {
  createPublisher,
} from "./netlify/functions/publish-content.mjs";
import events, { createWebhook } from "./netlify/functions/notion-events.mjs";
import { sources, preparePage, loadPage } from "./notion.mjs";
import { feedbackSchema, feedbackFields } from "./publication-feedback.mjs";
import { prepareSchema } from "./scripts/publication-schema.mjs";
import { ContentValidationError } from "./validation.mjs";
import { publicCatalog } from "./shared-catalog.mjs";
import { snapshotContent, PUBLISHED_KEY } from "./published-content.mjs";
import { importPhoto, fingerprint } from "./media-import.mjs";
import { restrictIntakeClient } from "./media-intake-policy.mjs";

const id = "a".repeat(32);
const request = () =>
  new Request("https://example.org/publish", {
    method: "POST",
    body: JSON.stringify({ page_id: id }),
  });
const copy = structuredClone;
function fixture(kind = "events") {
  const data = new Map([[PUBLISHED_KEY, { version: 1, records: {} }]]);
  let rev = 0,
    ticks = 0;
  const store = {
    get: async (k) => copy(data.get(k)),
    getWithMetadata: async (k) => ({
      data: copy(data.get(k)),
      etag: String(rev),
    }),
    async setJSON(k, value, cond) {
      if (cond?.onlyIfMatch && cond.onlyIfMatch !== String(rev))
        return { modified: false };
      data.set(k, copy(value));
      rev++;
      return { modified: true };
    },
    delete: async (k) => data.delete(k),
  };
  const page = {
    id,
    parent: { data_source_id: sources[kind] },
    properties: {
      Name: { title: [{ plain_text: "Night" }] },
      Slug: { rich_text: [{ plain_text: "night" }] },
      Status: { id: "status", status: { name: "Published" } },
      "Publish Date": { date: { start: "2026-12-18" } },
      ...Object.fromEntries(
        feedbackFields.map((name) => [name, { id: name + "-id" }]),
      ),
    },
  };
  function edit(properties) {
    for (const [key, value] of Object.entries(properties))
      page.properties[key] = { ...page.properties[key], ...value };
    page.last_edited_time = new Date(
      Date.UTC(2026, 11, 18, 12, ++ticks),
    ).toISOString();
  }
  edit({});
  const writes = [];
  const opts = {
    fetchPage: async () => copy(page),
    openStore: async () => store,
    authorize: () => true,
    prepare: async (p) => ({
      fingerprint: p.properties.Name.title[0].plain_text,
      blocks: [],
    }),
    load: async (p) => ({
      name: p.properties.Name.title[0].plain_text,
      slug: "night",
      id,
    }),
    updatePage: async (key, patch) => {
      assert.equal(key, id);
      assert.equal(Object.hasOwn(patch, "Status"), false);
      writes.push(patch);
      edit(patch);
      return copy(page);
    },
  };
  const run = async (changed) =>
    (await createPublisher(opts)(request(), {}, changed)).json();
  return {
    store,
    page,
    edit,
    opts,
    run,
    writes,
    record: () => data.get(PUBLISHED_KEY).records[id],
    status: () => page.properties["Publication Status"]?.select?.name,
    notice: () =>
      page.properties["Publication Notice"]?.rich_text?.[0]?.text?.content,
  };
}

test("migration only adds missing columns, supports dry run and fails closed on incompatible types", async () => {
  const rows = {};
  const writes = [];
  const client = async (path, patch, method) => {
    const properties = (rows[path] ??= { Status: { type: "status" } });
    if (patch) {
      assert.equal(method, "PATCH");
      writes.push(path);
      for (const [name, schema] of Object.entries(patch.properties))
        properties[name] = { type: Object.keys(schema)[0], ...schema };
    }
    return { properties };
  };
  assert.equal((await prepareSchema(client, sources)).length, 4);
  assert.equal(writes.length, 0);
  await prepareSchema(client, sources, true);
  assert.equal(writes.length, 4);
  await prepareSchema(client, sources, true);
  assert.equal(writes.length, 4);
  Object.values(rows)[3]["Publication Notice"] = { type: "number" };
  await assert.rejects(prepareSchema(client, sources, true), /incompatible/);
  assert.equal(writes.length, 4);
});

for (const kind of Object.keys(sources))
  test(
    kind +
      " receives progress, confirmation and withdrawal without exposing diagnostics",
    async () => {
      const f = fixture(kind);
      assert.equal((await f.run()).published, true);
      assert.deepEqual(
        f.writes.map((x) => x["Publication Status"].select.name),
        ["Syncing", "Live"],
      );
      const p = f.page.properties;
      const url = p["Published URL"].url;
      assert.ok(
        url.endsWith(kind === "gallery" ? "/gallery/" : "/" + kind + "/night/"),
      );
      const at = p["Last Published"].date.start;
      assert.equal(at, f.record().publishedAt);
      assert.equal((await f.run()).unchanged, true);
      assert.equal(f.writes.length, 2);
      const output = JSON.stringify(
        publicCatalog(snapshotContent(await f.store.get(PUBLISHED_KEY))),
      );
      assert.doesNotMatch(output, /Notice|Publication|publishedAt|fingerprint/);
      f.edit({ Status: { status: { name: "Archived" } } });
      await f.run();
      assert.equal(f.status(), "Draft");
      assert.equal(f.record().item, null);
      assert.equal(p["Published URL"].url, null);
      assert.equal(p["Last Published"].date.start, at);
      assert.equal((await f.run()).unchanged, true);
    },
  );

test("validation explains the failure, preserves the live value and clears on recovery", async () => {
  const f = fixture();
  await f.run();
  f.edit({ Name: { title: [] } });
  assert.equal((await f.run()).published, false);
  assert.equal(f.record().item.name, "Night");
  assert.equal(f.status(), "Issue");
  assert.match(f.notice(), /Name is required/);
  assert.match(f.notice(), /Stage: Validate/);
  assert.match(f.notice(), /Next step/);
  assert.equal((await f.run(["Publication Notice-id"])).ignored, true);
  f.edit({ Name: { title: [{ plain_text: "Evening" }] } });
  await f.run(["Publication Notice-id", "name"]);
  assert.equal(f.record().item.name, "Evening");
  assert.equal(f.status(), "Live");
  assert.equal(f.notice(), undefined);
  assert.equal(await f.store.get("publishing-errors/" + id), undefined);
});

test("upstream failures stay retryable and private details never reach the notice", async () => {
  const f = fixture();
  f.opts.load = async () => {
    throw Error("Notion 503 at https://host?token=secret");
  };
  await assert.rejects(f.run(), /503/);
  assert.equal(f.status(), "Issue");
  assert.match(f.notice(), /HTTP 503/);
  assert.doesNotMatch(f.notice(), /token|secret|host/);
  f.opts.load = async () => {
    throw new ContentValidationError("Image could not be read");
  };
  await f.run();
  assert.match(f.notice(), /upload format/);
  assert.equal(f.record(), undefined);
});

test("a failed confirmation retries without republishing or restamping", async () => {
  const f = fixture(),
    update = f.opts.updatePage;
  f.opts.updatePage = async (key, patch) => {
    if (patch["Publication Status"]?.select.name === "Live")
      throw Error("Notion 503");
    return update(key, patch);
  };
  await assert.rejects(f.run(), /503/);
  assert.equal(f.status(), "Issue");
  assert.match(f.notice(), /Catalog committed/);
  const actual = copy(f.record());
  f.opts.updatePage = update;
  assert.equal((await f.run()).unchanged, true);
  assert.deepEqual(f.record(), actual);
  assert.equal(f.status(), "Live");
});

test("an edit during progress writeback is re-read, and trashed pages receive no patches", async () => {
  const f = fixture(),
    update = f.opts.updatePage;
  f.opts.updatePage = async (key, patch) => {
    await update(key, patch);
    if (patch["Publication Status"]?.select.name === "Syncing")
      f.edit({ Name: { title: [{ plain_text: "Revised" }] } });
  };
  await f.run();
  assert.equal(f.record().item.name, "Revised");
  f.page.in_trash = true;
  f.edit({});
  const count = f.writes.length;
  await f.run();
  assert.equal(f.record().item, null);
  assert.equal(f.writes.length, count);
});

test("signed feedback-only webhooks skip work while mixed events still reach the publisher", async () => {
  const f = fixture();
  const token = "test-only";
  const handler = createWebhook({
    openStore: async () => ({ get: async () => ({ verified: true, token }) }),
    setupSecret: () => "setup",
    publish: createPublisher(f.opts),
  });
  async function deliver(ids) {
    const body = JSON.stringify({
      type: "page.properties_updated",
      entity: { id },
      data: { updated_properties: ids },
    });
    const signature =
      "sha256=" + createHmac("sha256", token).update(body).digest("hex");
    const req = new Request("https://example.org/notion-events/setup", {
      method: "POST",
      headers: { "x-notion-signature": signature },
      body,
    });
    return (await handler(req, {})).json();
  }
  assert.equal(
    (await deliver(feedbackFields.map((k) => k + "-id"))).ignored,
    true,
  );
  assert.equal(f.writes.length, 0);
  assert.equal(
    (await deliver(["status", "Publication Status-id"])).published,
    true,
  );
  for (const handler of [publish, events])
    assert.equal(
      (await handler(request(), { deploy: { context: "branch-deploy" } }))
        .status,
      403,
    );
});

test("feedback properties are excluded from fingerprints and venue zones survive publication", async (t) => {
  const f = fixture();
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(url.includes("/blocks/"));
    return Response.json({ results: [] });
  });
  const saved = process.env.NOTION_TOKEN;
  process.env.NOTION_TOKEN = "test-only";
  t.after(() => {
    if (saved === undefined) delete process.env.NOTION_TOKEN;
    else process.env.NOTION_TOKEN = saved;
  });
  f.edit({
    "Show Starts": {
      date: {
        start: "2026-12-18T19:00:00-05:00",
        time_zone: "America/New_York",
      },
    },
  });
  const before = await preparePage(f.page, f.store);
  f.edit(feedbackSchema);
  const after = await preparePage(f.page, f.store);
  assert.equal(before.fingerprint, after.fingerprint);
  const item = await loadPage(f.page, f.store, after);
  assert.equal(
    publicCatalog({ events: [item] }).content.events[0].timeZone,
    "America/New_York",
  );
});

test("the restricted uploader creates a Draft and cannot grant itself Live status", async () => {
  const bytes = await sharp({
    create: { height: 2, width: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const source = sources.gallery,
    uploadSession = "b".repeat(32);
  const receipts = {
    getWithMetadata: async () => null,
    setJSON: async () => ({ modified: true }),
  };
  let page;
  const transport = async (path, payload) => {
    if (path === "file_uploads") return { id: "test-file" };
    if (path === "file_uploads/test-file/send") return { status: "uploaded" };
    if (path === "pages") {
      page = payload;
      return { id };
    }
    throw Error("Unexpected path " + path);
  };
  const client = restrictIntakeClient(
    transport,
    { media: source },
    { uploadSession, expectedHash: fingerprint(bytes) },
  );
  await importPhoto({
    bytes,
    filename: "photo.png",
    metadata: {},
    source,
    client,
    receipts,
    plainIntake: true,
    uploadSession,
  });
  assert.equal(page.properties.Status.status.name, "Draft");
  assert.equal(page.properties["Publication Status"].select.name, "Draft");
  const fresh = restrictIntakeClient(
    transport,
    { media: source },
    { uploadSession, expectedHash: fingerprint(bytes) },
  );
  await fresh("file_uploads", {
    mode: "single_part",
    filename: "photo.png",
    content_type: "image/png",
  });
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "image/png" }), "photo.png");
  await fresh("file_uploads/test-file/send", null, { form });
  page.properties["Publication Status"].select.name = "Live";
  await assert.rejects(fresh("pages", page), /outside draft-only/);
});

test("feedback-only changes to banner metadata do not prevent clearing the prior choice", async () => {
  const f = fixture("gallery"),
    old = "b".repeat(32);
  const oldRow = copy(f.page);
  oldRow.id = old;
  oldRow.properties["Homepage Banner"] = { checkbox: true };
  const snapshot = await f.store.get(PUBLISHED_KEY);
  snapshot.records[old] = {
    id: old,
    kind: "gallery",
    revision: "2026-12-10T00:00:00Z",
    fingerprint: "Night",
    item: { slug: "old", homepageBanner: true },
  };
  await f.store.setJSON(PUBLISHED_KEY, snapshot);
  const read = f.opts.fetchPage,
    write = f.opts.updatePage;
  f.opts.fetchPage = async (key) => (key === old ? copy(oldRow) : read(key));
  f.opts.updatePage = async (key, patch) => {
    if (key === old) {
      assert.deepEqual(patch, { "Homepage Banner": { checkbox: false } });
      Object.assign(oldRow.properties, patch);
    } else await write(key, patch);
  };
  f.opts.load = async () => ({ slug: "new", id, homepageBanner: true });
  await f.run();
  assert.equal(oldRow.properties["Homepage Banner"].checkbox, false);
  assert.equal(
    f.page.properties["Published URL"].url,
    "https://www.offroutepresents.com/",
  );
});

test("a storage outage reaches Notion, a failed notice still signals retry", async () => {
  const f = fixture();
  f.opts.openStore = async () => {
    throw Error("private service details");
  };
  await assert.rejects(f.run(), /private service/);
  assert.equal(f.status(), "Issue");
  assert.match(f.notice(), /Open publication store/);
  assert.doesNotMatch(f.notice(), /private service/);
  f.edit({ Name: { title: [] } });
  f.opts.updatePage = async () => {
    throw Error("offline");
  };
  await assert.rejects(f.run(), /private service/);
});

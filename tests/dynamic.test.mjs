import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { authenticated } from "../auth.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { sources } from "../notion.mjs";
import { requiredFields } from "../validation.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { MemoryStore } from "./helpers.mjs";
import fixture from "./fixture.json" with { type: "json" };

const now = new Date("2026-11-19T15:00:00Z");

test("authentication fails closed and accepts only the exact header", (t) => {
  process.env.PUBLISH_SECRET = "test-secret";
  t.after(() => delete process.env.PUBLISH_SECRET);
  const req = (value) =>
    new Request("https://example.com", {
      headers: value ? { "x-publish-secret": value } : {},
    });
  assert.equal(authenticated(req()), false);
  assert.equal(authenticated(req("bad")), false);
  assert.equal(authenticated(req("test-secret")), true);
  delete process.env.PUBLISH_SECRET;
  assert.equal(authenticated(req("test-secret")), false);
});

test("only Name is required; missing optional fields are accepted", () => {
  const incomplete = {
    properties: {
      Name: { title: [{ plain_text: "Test" }] },
      Slug: { rich_text: [{ plain_text: "test" }] },
    },
  };
  assert.deepEqual(requiredFields(incomplete, "events"), []);
  incomplete.properties.Name.title = [];
  assert.deepEqual(requiredFields(incomplete, "events"), ["Name is required"]);
});

test("actual publisher loads Notion content, persists images, updates, rejects invalid data, and unpublishes", async (t) => {
  process.env.PUBLISH_SECRET = "test-secret";
  t.after(() => delete process.env.PUBLISH_SECRET);
  process.env.NOTION_TOKEN = "test-only";
  t.after(() => delete process.env.NOTION_TOKEN);
  const id = "11111111-1111-1111-1111-111111111111";
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, { version: 1, records: {} });
  const text = (value) => [{ plain_text: value }];
  let current = {
    id,
    parent: { data_source_id: sources.events },
    last_edited_time: "2026-11-19T18:00:00.000Z",
    properties: {
      Name: { title: text("Live event") },
      Slug: { rich_text: text("live-event") },
      Status: { status: { name: "Published" } },
      "Show Starts": { date: { start: "2026-12-01T20:00:00-07:00" } },
      "Cover Image": {
        files: [
          {
            type: "external",
            external: { url: "https://images.example/poster.webp" },
          },
        ],
      },
    },
  };
  const bytes = await readFile(
    "Resources/Placeholders/forest-dance-floor.webp",
  );
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/blocks/"))
      return Response.json({
        results: [
          { type: "paragraph", paragraph: { rich_text: text("The story") } },
        ],
        has_more: false,
      });
    if (String(url).startsWith("https://images.example/"))
      return new Response(bytes);
    throw Error("Unexpected request: " + url);
  });
  const publish = createPublisher({
    fetchPage: async () => structuredClone(current),
    openStore: async () => store,
  });
  const req = () =>
    new Request("https://example.com/publish", {
      method: "POST",
      headers: { "x-publish-secret": "test-secret" },
      body: JSON.stringify({ data: { id } }),
    });
  let response = await publish(req());
  assert.equal((await response.json()).published, true);
  let item = snapshotContent(await store.get(PUBLISHED_KEY)).events[0];
  assert.equal(item.name, "Live event");
  assert.match(item.image, /^\/content-images\//);
  assert.ok(item.imageWidth > 0);
  assert.match(item.body, /The story/);
  assert.ok(await store.get("media/" + item.image.split("/").pop()));
  current.last_edited_time = "2026-11-19T18:01:00.000Z";
  current.properties.Name.title = text("Updated event");
  await publish(req());
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events[0].name,
    "Updated event",
  );
  current.last_edited_time = "2026-11-19T18:02:00.000Z";
  current.properties.Name.title = [];
  response = await publish(req());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).published, false);
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events[0].name,
    "Updated event",
  );
  assert.ok(await store.get("publishing-errors/" + id));
  current.properties.Status.status.name = "Draft";
  current.last_edited_time = "2026-11-19T18:03:00.000Z";
  await publish(req());
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events.length,
    0,
  );
  assert.equal(await store.get("publishing-errors/" + id), null);
});

test("publisher refuses unauthorized and unrelated pages before storage access", async () => {
  const publish = createPublisher({
    fetchPage: () => {
      throw Error("Should not fetch");
    },
  });
  assert.equal(
    (await publish(new Request("https://example.com/publish"))).status,
    401,
  );
});

test('webhooks verify raw-body signatures and reject changed payloads', async () => {
  const {createWebhook} = await import('../netlify/functions/notion-events.mjs');
  const {createHmac} = await import('node:crypto');
  const store = new MemoryStore(); let calls = 0;
  const hook = createWebhook({openStore:async()=>store, setupSecret:()=> 'setup', publish:async req=>{ calls++; assert.equal((await req.json()).page_id,'abc'); return Response.json({applied:true}); }});
  const req = (body,signature) => new Request('https://example.com/notion-events/setup',{method:'POST',body,headers:signature?{'x-notion-signature':signature}:{}});
  await hook(req(JSON.stringify({verification_token:'token'})));
  const raw = JSON.stringify({type:'page.content_updated',entity:{id:'abc'}});
  const sig = 'sha256='+createHmac('sha256','token').update(raw).digest('hex');
  assert.equal((await hook(req(raw))).status,401);
  assert.equal((await hook(req(raw+' ',sig))).status,401);
  assert.equal((await hook(req(raw,sig))).status,200);
  assert.equal(calls,1);
  assert.equal((await hook(new Request('https://example.com/notion-events/setup',{headers:{'x-setup-secret':'setup'}}))).status,403);
});

test('duplicate events skip loading media and body edits update without a status change', async t => {
  process.env.PUBLISH_SECRET = 'test-secret'; t.after(()=>delete process.env.PUBLISH_SECRET);
  const id = '22222222-2222-2222-2222-222222222222';
  const store = new MemoryStore(); await store.setJSON(PUBLISHED_KEY,{version:1,records:{}});
  let fingerprint = 'first', loads = 0;
  const current = {id,parent:{data_source_id:sources.events},last_edited_time:'2026-12-03T01:00:00Z',properties:{Name:{title:[{plain_text:'Event'}]},Slug:{rich_text:[{plain_text:'event'}]},Status:{status:{name:'Published'}}}};
  const publish = createPublisher({fetchPage:async()=>structuredClone(current),openStore:async()=>store,prepare:async()=>({fingerprint}),load:async()=>{loads++;return {id,slug:'event',body:fingerprint};}});
  const req=()=>new Request('https://example.com/publish',{method:'POST',headers:{'x-publish-secret':'test-secret'},body:JSON.stringify({page_id:id})});
  await publish(req()); await publish(req()); assert.equal(loads,1);
  fingerprint='edited body'; current.last_edited_time='2026-12-03T01:01:00Z'; await publish(req());
  assert.equal(loads,2); assert.equal((await store.get(PUBLISHED_KEY)).records[id].item.body,'edited body');
});

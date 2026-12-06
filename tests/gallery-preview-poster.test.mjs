import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { createPublishedCatalog } from "../netlify/functions/published-catalog.mjs";
import site from "../netlify/functions/site.mjs";
import { sources } from "../notion.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { CATALOG_URL, CONTENT_ORIGIN } from "../shared-catalog.mjs";
import { MemoryStore } from "./helpers.mjs";

test("Gallery media flows through publisher, public catalog and the real branch-preview reader", async t => {
  const bytes = await readFile("Resources/Placeholders/forest-dance-floor.webp");
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, { version: 1, records: {} });
  const api = createPublishedCatalog({ readContent: async () => snapshotContent(await store.get(PUBLISHED_KEY)) });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === CATALOG_URL) {
      assert.equal(options.cache, "no-store");
      assert.deepEqual(options.headers, { Accept: "application/json" });
      return api(new Request(url), { deploy: { context: "production" } });
    }
    assert.equal(String(url), "https://media.example/poster.webp");
    return new Response(bytes);
  });
  const id = "11111111-1111-1111-1111-111111111111";
  let withPoster = true;
  const publish = createPublisher({
    authorize: () => true,
    openStore: async () => store,
    fetchPage: async () => ({ id, parent: { data_source_id: sources.gallery }, last_edited_time: withPoster ? "2026-12-06T00:00:00Z" : "2026-12-06T00:01:00Z", properties: {
      Name: { title: [{ plain_text: "Video with Upload poster" }] },
      Slug: { rich_text: [{ plain_text: "poster-video" }] },
      Status: { status: { name: "Published" } },
      Upload: { files: withPoster ? [{ type: "external", external: { url: "https://media.example/poster.webp" } }] : [] },
      "Content Source URL": { url: "https://youtu.be/abcdefghijk" },
    } }),
    prepare: async () => ({ blocks: [], fingerprint: withPoster ? "poster" : "fallback" }),
  });
  const request = () => new Request("https://publisher.example/publish", { method: "POST", body: JSON.stringify({ page_id: id }) });
  assert.equal((await publish(request())).status, 200);
  const context = { deploy: { context: "branch-deploy" } };
  let response = await site(new Request("https://preview.example/gallery/"), context);
  let html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /data-video="https:\/\/www.youtube-nocookie.com\/embed\/abcdefghijk"/);
  assert.ok(html.includes('data-image="' + CONTENT_ORIGIN + '/content-images/'));
  assert.match(html, /class="play-label">Play video/);
  assert.match(html, /alt="Video with Upload poster"/);
  assert.equal((html.match(/<figcaption>Video with Upload poster<\/figcaption>/g) || []).length, 1);
  withPoster = false;
  await publish(request());
  response = await site(new Request("https://preview.example/gallery/"), context);
  html = await response.text();
  assert.match(html, /data-image="" data-video="https:\/\/www.youtube-nocookie.com/);
  assert.match(html, /class="video-poster">Play video/);
});

test("real branch reader renders legacy catalog images with Name alt text, never an old Image Alt override", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url, CATALOG_URL);
    return Response.json({version:1,content:{artists:[],events:[],posts:[],gallery:[{
      id:"legacy",name:"Notion page title",alt:"Old separate alt override",caption:"Old separate caption override",credit:"Photographer",image:CONTENT_ORIGIN+"/content-images/0123456789abcdef01234567.webp",
    }]}});
  });
  const response=await site(new Request("https://preview.example/gallery/"),{deploy:{context:"branch-deploy"}});
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(html,/alt="Notion page title"/);
  assert.doesNotMatch(html,/Old separate alt override/);
  assert.doesNotMatch(html,/Old separate caption override/);
  assert.equal((html.match(/<figcaption>Notion page title<small>Photographer<\/small><\/figcaption>/g) || []).length, 1);
});

import {
  ACTIVE_MEDIA_SOURCES,
  ACTIVE_RECEIPT_STORE,
  restrictIntakeClient,
} from "../media-intake-policy.mjs";
import { intakeConfig } from "../media-upload-service.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { publicCatalog } from "../shared-catalog.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { MemoryStore } from "./helpers.mjs";
import {
  intakeFixture,
  testBuild,
  testRuntime,
  uploadChunkFixture,
  testEnv,
} from "./media-upload-fixture.mjs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
const activeEnv = {
  MEDIA_UPLOAD_MODE: "active-media-drafts",
  MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN: "fake-dedicated-uploader-token",
};
const photo = await sharp({
  create: { width: 12, height: 8, channels: 3, background: "#95401a" },
})
  .png()
  .toBuffer();
test("active Media mode is explicit, fixed to verified sources, explicitly credentialed and private", () => {
  const settings = intakeConfig(activeEnv,testBuild);
  assert.deepEqual(settings.sources, ACTIVE_MEDIA_SOURCES);
  assert.equal(settings.token, "fake-dedicated-uploader-token");
  assert.equal(
    settings.receiptStore,
    "off-route-media-intake-active-drafts-v1",
  );

  assert.equal(
    ACTIVE_MEDIA_SOURCES.media,
    "42d27987-1128-8191-877a-000bee6a2fef",
  );
  for (const env of [
    {
      ...activeEnv,
      MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN: "test",
      MEDIA_UPLOAD_TEST_NOTION_TOKEN: "test",
    },
    { ...activeEnv, MEDIA_UPLOAD_ACTIVE_SOURCE: "another-table" },
    { ...activeEnv, MEDIA_UPLOAD_MODE: "automatic" },
    {},
  ])
    assert.equal(intakeConfig(env,testBuild), null);
});
test("active chunk intake attaches unchanged bytes as a session-scoped Draft without metadata or publication", async () => {
  const f = await uploadChunkFixture(photo, { env: activeEnv, sources: ACTIVE_MEDIA_SOURCES });
  assert.equal(f.response.status, 200);
  assert.equal((await f.response.json()).state, "draft");
  assert.deepEqual(f.files, [photo]);
  const creation = f.calls.find(c => c.path === "pages");
  assert.equal(creation.body.parent.data_source_id, ACTIVE_MEDIA_SOURCES.media);
  assert.equal(creation.body.properties.Status.status.name, "Draft");
  assert.match(creation.body.properties["Import ID"].rich_text[0].text.content, /^session:/);
  assert.deepEqual(Object.keys(creation.body.properties).sort(), ["Import ID", "Name", "Status", "Upload"]);
  assert.ok(f.calls.every(c => c.headers.Authorization === "Bearer fake-dedicated-uploader-token"));
});
test("Notion policy blocks all existing-record and schema mutations, other source queries, and publishing", async () => {
  let calls = 0;
  const client = restrictIntakeClient(async () => {
    calls++;
    return {};
  }, ACTIVE_MEDIA_SOURCES, { uploadSession: randomUUID(), expectedHash: "0".repeat(64) });
  for (const [path, payload, options] of [
    [
      "pages/existing",
      { properties: { Status: { status: { name: "Published" } } } },
      { method: "PATCH" },
    ],
    ["pages/existing", null, { method: "DELETE" }],
    [
      "data_sources/" + ACTIVE_MEDIA_SOURCES.media,
      { properties: {} },
      { method: "PATCH" },
    ],
    [
      "data_sources/11111111-1111-4111-8111-111111111111/query",
      {
        filter: { property: "Status", status: { equals: "Published" } },
        page_size: 100,
      },
      {},
    ],
    [
      "data_sources/" + ACTIVE_MEDIA_SOURCES.events + "/query",
      {
        filter: { property: "Status", status: { equals: "Draft" } },
        page_size: 100,
      },
      {},
    ],
    [
      "pages",
      {
        parent: {
          type: "data_source_id",
          data_source_id: ACTIVE_MEDIA_SOURCES.media,
        },
        properties: { Status: { status: { name: "Published" } } },
      },
      {},
    ],
    [
      "file_uploads/not-created-by-this-request/send",
      null,
      { form: new FormData() },
    ],
    [
      "file_uploads",
      { mode: "external_url", external_url: "https://example.com/file" },
      {},
    ],
  ])
    await assert.rejects(
      client(path, payload, options),
      (error) => error.status === 403,
    );
  assert.equal(calls, 0);
});
test("an active-table new Draft remains excluded through the publisher and public catalog", async () => {
  const f = await uploadChunkFixture(photo, { env: activeEnv, sources: ACTIVE_MEDIA_SOURCES });
  assert.equal(f.response.status, 200);
  const row = {
    ...f.rows[0],
    parent: { data_source_id: ACTIVE_MEDIA_SOURCES.media },
    created_time: "2026-12-06T00:00:00Z",
    last_edited_time: "2026-12-06T00:01:00Z",
  };
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, { version: 1, records: {} });
  let touched = 0;
  const never = async () => {
    touched++;
    throw Error("Draft media must not load or write defaults");
  };
  const publish = createPublisher({
    authorize: () => true,
    fetchPage: async () => row,
    openStore: async () => store,
    load: never,
    prepare: never,
    updatePage: never,
  });
  const response = await publish(
    new Request("https://production.example/publish", {
      method: "POST",
      body: JSON.stringify({ page_id: row.id }),
    }),
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).published, false);
  assert.equal(touched, 0);
  assert.deepEqual(
    publicCatalog(snapshotContent(await store.get(PUBLISHED_KEY))).content
      .gallery,
    [],
  );
});


test("dev ignores inherited live credentials, validates drafts and sweeps expired bytes",async()=>{
 const build={...testBuild,context:"branch-deploy",branch:"dev"};
 const context={...testRuntime,deploy:{...testRuntime.deploy,context:build.context}};
 const env={...activeEnv,...testEnv};
 const policy=intakeConfig(env,build);
 assert.ok(!policy.token && !policy.sources && !policy.receiptStore);
 assert.notEqual(policy.store,intakeConfig(env,testBuild).store);
 for(const override of [{branch:"main"},{branch:"feature/gallery"},{context:"production"},{siteId:"other"}])
   assert.equal(intakeConfig(env,{...build,...override}),null);
 const options={env,build,context};
 const f=await uploadChunkFixture(photo,options);
 assert.equal((await f.response.json()).temporary,true);
 assert.equal(f.calls.length,0);
 const {sweepExpired,SESSION_TTL}=await import("../media-upload-chunks.mjs");
 const prefix="sessions/"+f.session.id+"/";
 const {owner}=await f.temp.get(prefix+"manifest");
 const receipt=await f.handler(f.req("receipt?id="+f.session.id,undefined,"GET"),context);
 assert.equal((await receipt.json()).state,"draft");
 await sweepExpired(f.temp,Date.now(),owner);
 assert.deepEqual(Buffer.from(await f.temp.get(prefix+"chunk-0")),photo);
 await sweepExpired(f.temp,Date.now()+SESSION_TTL+100,owner);
 assert.equal(await f.temp.get(prefix+"chunk-0"),null);
 const bad=await uploadChunkFixture(Buffer.from("not a photo"),options);
 assert.equal((await bad.response.json()).state,"failed");
 assert.equal(bad.calls.length,0);
});

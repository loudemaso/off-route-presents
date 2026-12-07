import {
  ACTIVE_MEDIA_SOURCES,
  ACTIVE_RECEIPT_STORE,
  restrictIntakeClient,
} from "../media-intake-policy.mjs";
import { createIntakeAPI, intakeConfig } from "../media-upload-service.mjs";
import { createUploadPage } from "../netlify/functions/media-upload.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { publicCatalog } from "../shared-catalog.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { MemoryStore } from "./helpers.mjs";
import {
  intakeFixture,
  testBuild,
  testRuntime,
  relationID,
  testEnv,
} from "./media-upload-fixture.mjs";
import { createHash } from "node:crypto";
import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
const activeEnv = {
  MEDIA_UPLOAD_MODE: "active-media-drafts",
  MEDIA_UPLOAD_IDENTITY_READY: "invite-only",
  MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN: "fake-dedicated-uploader-token",
};
const photo = await sharp({
  create: { width: 12, height: 8, channels: 3, background: "#95401a" },
})
  .png()
  .toBuffer();
const metadata = {
  events: [relationID],
  artists: [relationID],
  posts: [relationID],
  credit: "Test credit",
};
function upload(details = metadata) {
  const form = new FormData();
  form.append("photo", new Blob([photo], { type: "image/png" }), "test.png");
  form.append("metadata", JSON.stringify(details));
  return new Request("https://preview.example/api/media-upload/photo", {
    method: "POST",
    headers: { Origin: "https://preview.example" },
    body: form,
  });
}
const api = (f) =>
  createIntakeAPI({
    env: activeEnv,
    build: testBuild,
    identity: async () => ({ id: "lou-fixture", roles: ["uploader"] }),
    clientFactory: f.clientFactory,
    storeFactory: (settings) => {
      assert.equal(settings.receiptStore, ACTIVE_RECEIPT_STORE);
      return f.store;
    },
  });

test("active Media mode is explicit, fixed to verified sources, explicitly credentialed and private", () => {
  const settings = intakeConfig(activeEnv);
  assert.deepEqual(settings.sources, ACTIVE_MEDIA_SOURCES);
  assert.equal(settings.token, "fake-dedicated-uploader-token");
  assert.equal(
    settings.receiptStore,
    "off-route-media-intake-active-drafts-v1",
  );
  assert.notEqual(settings.receiptStore, intakeConfig(testEnv).receiptStore);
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
    { MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN: "unused" },
  ])
    assert.equal(intakeConfig(env), null);
});
test("active intake attaches unchanged bytes and creates only a Draft in existing Media, without edits or publication", async () => {
  const f = intakeFixture(ACTIVE_MEDIA_SOURCES),
    handler = api(f);
  const response = await handler(upload(), testRuntime);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.state, "draft");
  assert.match(result.message, /the Media table/);
  assert.doesNotMatch(result.message, /isolated/);
  assert.deepEqual(f.files, [photo]);
  assert.equal(f.rows.length, 1);
  const creation = f.calls.find((c) => c.path === "pages");
  assert.equal(creation.body.parent.data_source_id, ACTIVE_MEDIA_SOURCES.media);
  assert.equal(creation.body.properties.Status.status.name, "Draft");
  assert.deepEqual(Object.keys(creation.body).sort(), ["parent", "properties"]);
  assert.equal(
    creation.body.properties["Import ID"].rich_text[0].text.content,
    createHash("sha256").update(photo).digest("hex"),
  );
  assert.ok(
    f.calls.every(
      (c) => c.headers.Authorization === "Bearer fake-dedicated-uploader-token",
    ),
  );
  assert.equal(
    (await (await handler(upload(), testRuntime)).json()).state,
    "duplicate",
  );
  assert.equal(
    (await handler(upload({ ...metadata, credit: "different" }), testRuntime))
      .status,
    409,
  );
  assert.equal(f.rows.length, 1);
  const off = { deploy: { context: "production" } };
  assert.equal((await handler(upload(), off)).status, 404);
  const html = await (
    await createUploadPage({
      env: activeEnv,
      build: testBuild,
      identity: async () => ({ id: "lou-fixture", roles: ["uploader"] }),
    })(new Request("https://preview.example/media-upload/"), testRuntime)
  ).text();
  assert.match(html, /<h1>Media Upload<\/h1>/);
  assert.doesNotMatch(html, /the isolated Media table as Drafts/);
});
test("Notion policy blocks all existing-record and schema mutations, other source queries, and publishing", async () => {
  let calls = 0;
  const client = restrictIntakeClient(async () => {
    calls++;
    return {};
  }, ACTIVE_MEDIA_SOURCES);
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
  const f = intakeFixture(ACTIVE_MEDIA_SOURCES);
  assert.equal((await api(f)(upload(), testRuntime)).status, 200);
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

test('authorized preview reuses publisher credential with fixed Draft destination and no secret in HTML',async()=>{
const env={NOTION_TOKEN:'fake-existing-publisher-token'};
assert.equal(intakeConfig(env,testBuild).token,env.NOTION_TOKEN);
assert.equal(intakeConfig(env,{...testBuild,branch:'other'}),null);
assert.equal(intakeConfig(env,{...testBuild,context:'production'}),null);
assert.equal(intakeConfig({},testBuild),null);
assert.equal(intakeConfig({...env,MEDIA_UPLOAD_MODE:'disabled'},testBuild),null);
const f=intakeFixture(ACTIVE_MEDIA_SOURCES);
const context={...testRuntime,user:{id:'netlify-user-fixture'}};
const handler=createIntakeAPI({env,build:testBuild,identity:async()=>({id:"website-fixture"}),clientFactory:token=>{assert.equal(token,env.NOTION_TOKEN);return f.clientFactory(token);},storeFactory:()=>f.store});
assert.equal((await handler(upload(),context)).status,200);
assert.equal(f.rows[0].properties.Status.status.name,'Draft');
assert.equal(f.calls.find(c=>c.path==='pages').body.parent.data_source_id,ACTIVE_MEDIA_SOURCES.media);
const html=await(await createUploadPage({env,build:testBuild,identity:async()=>({id:"website-fixture"})})(new Request('https://preview.example/media-upload/'),context)).text();
assert.match(html,/data-upload-mode="ready"/);
assert.doesNotMatch(html,/fake-existing-publisher-token/);
assert.equal((await handler(upload(),{...context,deploy:{context:'production'}})).status,404);
});

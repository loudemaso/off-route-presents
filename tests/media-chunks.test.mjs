import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { randomBytes, randomUUID } from "node:crypto";
import {
  createChunkAPI,
  CHUNK_SIZE,
  SESSION_TTL,
  TRANSFER_IDLE_TTL,
} from "../media-upload-chunks.mjs";
import { fingerprint, PHOTO_LIMIT, importPhoto } from "../media-import.mjs";
import { restrictIntakeClient } from "../media-intake-policy.mjs";
import { MemoryStore } from "./helpers.mjs";
import {
  intakeFixture,
  testEnv,
  testBuild,
  testRuntime,
} from "./media-upload-fixture.mjs";
import { renderUploadPage } from "../media-upload-page.mjs";
const photo = await sharp({
  create: { width: 20, height: 40, channels: 3, background: "#123456" },
})
  .png()
  .toBuffer();
const origin = "https://preview.example";
const request = (action, body, method = "POST") =>
  new Request(origin + "/api/media-upload/chunks/" + action, {
    method,
    headers: {
      origin,
      "content-type":
        body instanceof Buffer
          ? "application/octet-stream"
          : "application/json",
    },
    ...(body !== undefined
      ? { body: body instanceof Buffer ? body : JSON.stringify(body) }
      : {}),
  });
function fixture(options = {}) {
  const f = intakeFixture(),
    temp = new MemoryStore();
  temp.list = async function* () {
    yield { blobs: [...this.values.keys()].map((key) => ({ key })) };
  };
  const config = {
    env: testEnv,
    build: testBuild,
    identity: () => ({ id: "uploader" }),
    storeFactory: () => temp,
    receiptFactory: () => f.store,
    clientFactory: f.clientFactory,
    ...options,
  };
  const api = createChunkAPI(config);
  const call = (action, body, method, context = testRuntime, flags) =>
    api(request(action, body, method), context, flags);
  const begin = async (bytes = photo, extra = {}) => {
    const response = await call("start", {
      filename: "night.png",
      size: bytes.length,
      hash: fingerprint(bytes),
      ...extra,
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const chunks = async (session, bytes = photo) => {
    for (let i = 0; i < session.count; i++)
      assert.equal(
        (
          await call(
            `chunk?id=${session.id}&index=${i}`,
            bytes.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
            "PUT",
          )
        ).status,
        200,
      );
  };
  const process = (id) =>
    call("process", { id }, "POST", testRuntime, { process: true });
  return { ...f, temp, config, api, call, begin, chunks, process };
}
test("chunk intake preserves a large original, uploads Notion multipart, creates one plain Draft and removes temporary bytes", async () => {
  const bytes = await sharp(randomBytes(2800 * 2800 * 3), {
    raw: { width: 2800, height: 2800, channels: 3 },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  assert.ok(bytes.length > 20 * 1024 * 1024);
  const f = fixture(),
    session = await f.begin(bytes);
  await f.chunks(session, bytes);
  const result = await f.process(session.id);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).state, "draft");
  assert.deepEqual(Buffer.concat(f.files), bytes);
  assert.equal(f.rows.length, 1);
  assert.deepEqual(Object.keys(f.rows[0].properties).sort(), [
    "Import ID",
    "Name",
    "Status",
    "Upload",
  ]);
  assert.equal(
    f.calls.find((c) => c.path === "file_uploads").body.mode,
    "multi_part",
  );
  assert.ok(f.calls.some((c) => c.path.endsWith("/complete")));
  assert.ok(![...f.temp.values.keys()].some((k) => k.includes("chunk-")));
  assert.equal((await (await f.process(session.id)).json()).state, "draft");
  assert.equal(f.rows.length, 1);
  assert.equal(
    f.calls.filter((c) => c.path.startsWith("data_sources/")).length,
    0,
  );
  assert.equal(f.rows[0].properties["Import ID"].rich_text[0].text.content, "session:" + session.id);
});
test("ownership, auth, branch, method, origin, size, metadata and unknown actions fail closed", async () => {
  const f = fixture(),
    session = await f.begin();
  for (const action of [
    "config",
    "start",
    "chunk",
    "status",
    "receipt",
    "cancel",
    "process",
  ]) {
    const api = createChunkAPI({ ...f.config, identity: () => null });
    assert.equal((await api(request(action), testRuntime)).status, 401);
    assert.equal(
      (await f.api(request(action), { deploy: { context: "production" } }))
        .status,
      404,
    );
  }
  const other = createChunkAPI({
    ...f.config,
    identity: () => ({ id: "other" }),
  });
  assert.equal(
    (
      await other(
        request("status?id=" + session.id, undefined, "GET"),
        testRuntime,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await other(request("process", { id: session.id }), testRuntime, {
        process: true,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await f.call("start", {
        filename: "x.png",
        size: PHOTO_LIMIT + 1,
        hash: fingerprint(photo),
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await f.call("start", {
        filename: "x.png",
        size: photo.length,
        hash: fingerprint(photo),
        credit: "no",
      })
    ).status,
    400,
  );
  assert.equal((await f.call("wat")).status, 404);
  assert.equal((await f.call("config", {}, "POST")).status, 405);
  const foreign = request("start", {});
  foreign.headers.set("origin", "https://other.example");
  assert.equal((await f.api(foreign, testRuntime)).status, 403);
  assert.equal(f.calls.length, 0);
});
test("chunk retries are idempotent, conflicting or short chunks and incomplete assembly are rejected", async () => {
  const f = fixture(),
    session = await f.begin();
  await f.chunks(session);
  await f.chunks(session);
  assert.equal(
    (
      await f.call(
        `chunk?id=${session.id}&index=0`,
        Buffer.alloc(photo.length),
        "PUT",
      )
    ).status,
    409,
  );
  assert.equal(
    (await f.call(`chunk?id=${session.id}&index=0`, photo.subarray(1), "PUT"))
      .status,
    400,
  );
  const missing = await f.begin();
  assert.equal((await f.process(missing.id)).status, 409);
  await Promise.all([f.process(session.id), f.process(session.id)]);
  assert.equal(f.rows.length, 1);
});
test("each intentional repeat creates a new Draft without reading or changing earlier metadata; uncertain same-session retries stay locked", async () => {
  const f = fixture();
  let s = await f.begin(); await f.chunks(s);
  f.failSend(); assert.equal((await (await f.process(s.id)).json()).state, "failed");
  s = await f.begin(); await f.chunks(s);
  assert.equal((await (await f.process(s.id)).json()).state, "draft");
  f.rows[0].properties.Credit = { rich_text: [{ text: { content: "Added in Notion" } }] };
  const first = structuredClone(f.rows[0]);
  s = await f.begin(); await f.chunks(s);
  assert.equal((await (await f.process(s.id)).json()).state, "draft");
  assert.equal(f.rows.length, 2); assert.deepEqual(f.rows[0], first);
  assert.ok(!f.calls.some(c => c.path.startsWith("data_sources/")));
  assert.equal((await (await f.process(s.id)).json()).state, "draft");
  assert.equal(f.rows.length, 2, "same session replay is not a new intentional upload");
  const g = fixture(); s = await g.begin(); await g.chunks(s); g.ambiguousCreate();
  assert.equal((await (await g.process(s.id)).json()).state, "review");
  assert.equal((await (await g.process(s.id)).json()).state, "review");
  assert.equal(g.rows.length, 1);
  const receipt = await g.call("receipt?id=" + s.id, undefined, "GET");
  assert.equal((await receipt.json()).state, "uncertain");
  const t = await g.begin(); await g.chunks(t);
  assert.equal((await (await g.process(t.id)).json()).state, "draft");
  assert.equal(g.rows.length, 2, "new explicit session may intentionally import the same original");
});
test("expired sessions reject access and are removed on the next authenticated sweep; cancellation removes chunks", async () => {
  let time = 1000;
  const f = fixture({ now: () => time });
  const s = await f.begin();
  await f.chunks(s);
  time += SESSION_TTL + 1;
  assert.equal(
    (await f.call("status?id=" + s.id, undefined, "GET")).status,
    410,
  );
  assert.ok(![...f.temp.values.keys()].some(k => k.startsWith("sessions/")));
  const t = await f.begin();
  await f.chunks(t);
  time += SESSION_TTL + 1;
  assert.equal((await f.call("config", undefined, "GET")).status, 200);
  assert.ok(![...f.temp.values.keys()].some(k => k.startsWith("sessions/")));
  const u = await f.begin();
  await f.chunks(u);
  assert.equal((await f.call("cancel", { id: u.id })).status, 200);
  assert.ok(![...f.temp.values.keys()].some(k => k.includes("chunk-")));
  assert.equal((await (await f.call("status?id=" + u.id, undefined, "GET")).json()).state, "cancelled");
});
test("tampered complete bytes and fake image bytes cannot reach Notion", async () => {
  const f = fixture();
  const s = await f.begin(photo, { hash: "0".repeat(64) });
  await f.chunks(s);
  assert.equal((await f.process(s.id)).status, 400);
  const fake = Buffer.from("<script>not an image</script>"),
    t = await f.begin(fake);
  await f.chunks(t, fake);
  assert.equal((await (await f.process(t.id)).json()).state, "failed");
  assert.equal(f.calls.length, 0);
});
test("uploader has no tag or credit inputs and describes the larger unchanged originals", () => {
  const html = renderUploadPage({ mode: "ready" });
  assert.doesNotMatch(html, /<select|name="(?:credit|events|artists|posts)"/);
  assert.match(html, /Up to 50 MB each/);
  assert.match(html, /<h1>Media Upload<\/h1>/);
  assert.match(html, />Choose Photos<\/button><p id="upload-file-help">JPEG, PNG or WebP\. Up to 50 MB each\.<\/p>/);
  assert.doesNotMatch(html, /Original proportions, no resizing/);
  assert.doesNotMatch(html, /Use the file picker or drop files in this area|Up to two photos move through the queue together|Keep this tab open until finished/);
  assert.match(html, /class="upload-actions" id="upload-actions" hidden/);
  assert.doesNotMatch(html, /upload-summary|photos finished|upload-intro|One batch, one story|Drop your photos here|Add photos to the Media table|Nothing is published from this screen/);
  assert.match(html, /<button[^>]+id="upload-choose"[^>]*>Choose Photos<\/button>/);
  assert.match(html, /<input hidden tabindex="-1" id="upload-photos"/);
  assert.match(html, /id="upload-start" disabled>Upload<\/button>/);
  assert.match(html, /class="upload-secondary" type="button" id="upload-cancel" disabled>Cancel<\/button>/);
});

test("concurrent separate sessions of the same original each create their own Draft", async () => {
  const f = fixture(), a = await f.begin(), b = await f.begin();
  await Promise.all([f.chunks(a), f.chunks(b)]);
  const results = await Promise.all([f.process(a.id), f.process(b.id)]);
  const states = await Promise.all(results.map(async r => (await r.json()).state));
  assert.equal(f.rows.length, 2);
  assert.deepEqual(states, ["draft", "draft"]);
  assert.notEqual(f.rows[0].properties["Import ID"].rich_text[0].text.content, f.rows[1].properties["Import ID"].rich_text[0].text.content);
  assert.ok(!f.calls.some(c => c.path.startsWith("data_sources/")));
  assert.ok(![...f.temp.values.keys()].some(k => k.includes("chunk-")));
});

test("cancellation tombstone removes a late chunk and prevents a background save", async () => {
  const f = fixture(), session = await f.begin();
  let release, entered;
  const gate = new Promise(r => release = r), writing = new Promise(r => entered = r);
  const set = f.temp.set.bind(f.temp);
  f.temp.set = async (key, ...args) => { if (key.includes("chunk-")) { entered(); await gate; } return set(key, ...args); };
  const putting = f.call(`chunk?id=${session.id}&index=0`, photo, "PUT");
  await writing;
  assert.equal((await f.call("cancel", { id: session.id })).status, 200);
  release(); assert.equal((await putting).status, 409);
  assert.ok(![...f.temp.values.keys()].some(k => k.includes("chunk-")));
  assert.equal((await (await f.process(session.id)).json()).state, "cancelled");
  assert.equal(f.rows.length, 0); assert.equal(f.calls.length, 0);
});
test("Cancel cannot delete chunks from a claimed processor or remove its resulting Draft", async () => {
  const f = fixture(), session = await f.begin(); await f.chunks(session);
  let release, entered;
  const gate = new Promise(r => release = r), processing = new Promise(r => entered = r);
  const base = f.config.clientFactory;
  const api = createChunkAPI({ ...f.config, clientFactory: token => {
    const client = base(token);
    return async (...args) => { entered(); await gate; return client(...args); };
  }});
  const save = api(request("process", { id: session.id }), testRuntime, { process: true });
  await processing;
  assert.equal((await f.call("cancel", { id: session.id })).status, 409);
  assert.ok([...f.temp.values.keys()].some(k => k.includes("chunk-")));
  release(); assert.equal((await save).status, 200);
  const cancelled = await f.call("cancel", { id: session.id });
  assert.equal((await cancelled.json()).state, "draft");
  assert.equal(f.rows.length, 1);
});

test("new jobs clear owned stale and failed chunks while preserving active transfers, claimed processors and other users", async () => {
  let time = 1000;
  const f = fixture({ now: () => time });
  const sessions = [];
  for (let i = 0; i < 5; i++) { const s = await f.begin(); await f.chunks(s); sessions.push(s); }
  const [stale, active, claimed, foreign, failed] = sessions;
  const root = s => "sessions/" + s.id + "/";
  const foreignManifest = await f.temp.get(root(foreign) + "manifest", { type: "json" });
  await f.temp.setJSON(root(foreign) + "manifest", { ...foreignManifest, owner: "someone-else" });
  time += TRANSFER_IDLE_TTL + 1;
  await f.temp.setJSON(root(active) + "activity", { at: time });
  await f.temp.setJSON(root(claimed) + "lock", { at: time });
  await f.temp.setJSON(root(failed) + "result", { state: "failed" });
  await f.begin();
  for (const s of [stale, failed]) assert.equal(await f.temp.get(root(s) + "chunk-0"), null);
  for (const s of [active, claimed, foreign]) assert.ok(await f.temp.get(root(s) + "chunk-0"));
  assert.equal((await f.temp.get(root(stale) + "result", { type: "json" })).state, "cancelled");
  assert.equal(f.rows.length, 0);
});
test("cleanup rechecks a renewed upload lease after its atomic claim", async () => {
  let time = 1000;
  const f = fixture({ now: () => time }), s = await f.begin(); await f.chunks(s);
  time += TRANSFER_IDLE_TTL + 1;
  const setJSON = f.temp.setJSON.bind(f.temp);
  f.temp.setJSON = async (key, value, options) => {
    const result = await setJSON(key, value, options);
    if (key === "sessions/" + s.id + "/lock" && value.cancelled)
      await setJSON("sessions/" + s.id + "/activity", { at: time });
    return result;
  };
  await f.begin();
  assert.ok(await f.temp.get("sessions/" + s.id + "/chunk-0"));
  assert.equal(await f.temp.get("sessions/" + s.id + "/lock"), null);
});
test("cleanup failures fail the new start honestly and later starts retry cleanup", async () => {
  let time = 1000;
  const f = fixture({ now: () => time }), s = await f.begin(); await f.chunks(s);
  time += TRANSFER_IDLE_TTL + 1;
  const del = f.temp.delete.bind(f.temp);
  f.temp.delete = async key => { if (key.endsWith("chunk-0")) throw Error("storage unavailable"); return del(key); };
  const response = await f.call("start", { filename: "new.png", size: photo.length, hash: fingerprint(photo) });
  assert.equal(response.status, 503);
  assert.equal([...f.temp.values.keys()].filter(k => k.endsWith("/manifest")).length, 1);
  f.temp.delete = del; await f.begin();
  assert.equal(await f.temp.get("sessions/" + s.id + "/chunk-0"), null);
});
test("cleanup bounds manifest checks per start and rotates through larger queues", async () => {
  const f = fixture();
  const owner = fingerprint(Buffer.from(JSON.stringify(["website-v1", "fixture-team", "uploader"])));
  for (let i = 0; i < 101; i++) {
    const id = randomUUID(), p = "sessions/" + id + "/";
    await f.temp.setJSON(p + "manifest", { id, owner, count: 1, expires: Date.now() + SESSION_TTL });
    await f.temp.setJSON(p + "result", { state: "failed" });
    await f.temp.set(p + "chunk-0", photo);
  }
  await f.begin();
  assert.equal([...f.temp.values.keys()].filter(k => k.includes("chunk-")).length, 1);
  await f.begin();
  assert.equal([...f.temp.values.keys()].filter(k => k.includes("chunk-")).length, 0);
});

test("new jobs remove bytes from an interrupted old processor but preserve its review lock", async () => {
  let time = 1000;
  const f = fixture({ now: () => time }), s = await f.begin(); await f.chunks(s);
  await f.temp.setJSON("sessions/" + s.id + "/lock", { at: time });
  time += 21 * 60 * 1000; await f.begin();
  assert.equal(await f.temp.get("sessions/" + s.id + "/chunk-0"), null);
  assert.ok(await f.temp.get("sessions/" + s.id + "/lock"));
  assert.equal((await (await f.call("status?id=" + s.id, undefined, "GET")).json()).state, "review");
});
test("session intake policy denies existing-row queries and still verifies uploaded bytes", async () => {
  const f = fixture(), session = randomUUID();
  const sources = JSON.parse(testEnv.MEDIA_UPLOAD_TEST_SOURCES);
  const client = restrictIntakeClient(f.clientFactory("fixture"), sources, { uploadSession: session, expectedHash: "0".repeat(64) });
  await assert.rejects(client(`data_sources/${sources.media}/query`, { filter: { property: "Import ID", rich_text: { equals: fingerprint(photo) } }, page_size: 2 }), e => e.code === "policy");
  await assert.rejects(importPhoto({ bytes: photo, filename: "night.png", source: sources.media, client, receipts: f.store, plainIntake: true, uploadSession: session }), e => e.code === "reconcile");
  assert.equal(f.rows.length, 0);
});

test("new signed-in jobs clean eligible legacy team chunks without adopting active legacy sessions", async () => {
  const f = fixture(), owner = fingerprint(Buffer.from(testRuntime.user.id));
  const failed = randomUUID(), active = randomUUID();
  for (const id of [failed, active]) {
    await f.temp.setJSON("sessions/"+id+"/manifest", {id,owner,count:1,expires:Date.now()+SESSION_TTL});
    await f.temp.set("sessions/"+id+"/chunk-0",photo);
  }
  await f.temp.setJSON("sessions/"+failed+"/result",{state:"failed"});
  await f.begin();
  assert.equal(f.temp.values.has("sessions/"+failed+"/chunk-0"),false);
  assert.equal(f.temp.values.has("sessions/"+active+"/chunk-0"),true);
  const response = await createChunkAPI(f.config)(request("status?id="+active,undefined,"GET"),testRuntime);
  assert.equal(response.status,404);
});

test("legacy status alias preserves session response, ownership and dual-auth checks", async()=>{
  const { config } = await import("../netlify/functions/media-chunks.mjs");
  assert.deepEqual(config.path,["/api/media-upload/chunks/:action","/api/media-upload/status"]);
  const f=fixture(), session=await f.begin();
  const legacy=new Request(origin+"/api/media-upload/status?id="+session.id);
  const canonical=request("status?id="+session.id,undefined,"GET");
  assert.deepEqual(await(await f.api(legacy,testRuntime)).json(),await(await f.api(canonical,testRuntime)).json());
  assert.equal((await createChunkAPI({...f.config,identity:()=>null})(legacy,testRuntime)).status,401);
  assert.equal((await createChunkAPI({...f.config,identity:()=>({id:"other"})})(legacy,testRuntime)).status,404);
  assert.equal((await f.api(legacy,{...testRuntime,user:undefined})).status,401);
});

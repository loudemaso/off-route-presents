import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import {
  createChunkAPI,
  CHUNK_SIZE,
  SESSION_TTL,
} from "../media-upload-chunks.mjs";
import { fingerprint, PHOTO_LIMIT } from "../media-import.mjs";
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
    1,
  );
});
test("ownership, auth, branch, method, origin, size, metadata and unknown actions fail closed", async () => {
  const f = fixture(),
    session = await f.begin();
  for (const action of [
    "config",
    "start",
    "chunk",
    "status",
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
test("retryable Notion error and ambiguous creation preserve dedupe and never edit existing tags or credit", async () => {
  const f = fixture();
  let s = await f.begin();
  await f.chunks(s);
  f.failSend();
  assert.equal((await (await f.process(s.id)).json()).state, "failed");
  s = await f.begin();
  await f.chunks(s);
  assert.equal((await (await f.process(s.id)).json()).state, "draft");
  f.rows[0].properties.Credit = {
    rich_text: [{ text: { content: "Added in Notion" } }],
  };
  s = await f.begin();
  await f.chunks(s);
  assert.equal((await (await f.process(s.id)).json()).state, "duplicate");
  assert.equal(f.rows.length, 1);
  const g = fixture();
  s = await g.begin();
  await g.chunks(s);
  g.ambiguousCreate();
  assert.equal((await (await g.process(s.id)).json()).state, "review");
  s = await g.begin();
  await g.chunks(s);
  assert.equal((await (await g.process(s.id)).json()).state, "duplicate");
  assert.equal(g.rows.length, 1);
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
  assert.equal(f.temp.values.size, 0);
  const t = await f.begin();
  await f.chunks(t);
  time += SESSION_TTL + 1;
  assert.equal((await f.call("config", undefined, "GET")).status, 200);
  assert.equal(f.temp.values.size, 0);
  const u = await f.begin();
  await f.chunks(u);
  assert.equal((await f.call("cancel", { id: u.id })).status, 200);
  assert.equal(f.temp.values.size, 0);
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
  assert.match(
    html,
    /Add credit and event, artist or post links in Notion afterward/,
  );
});

test("concurrent separate sessions of the same original cannot create duplicate Drafts", async () => {
  const f = fixture(), a = await f.begin(), b = await f.begin();
  await Promise.all([f.chunks(a), f.chunks(b)]);
  const results = await Promise.all([f.process(a.id), f.process(b.id)]);
  const states = await Promise.all(results.map(async r => (await r.json()).state));
  assert.equal(f.rows.length, 1);
  assert.ok(states.includes("draft"));
  assert.ok(states.every(s => ["draft", "duplicate", "review"].includes(s)));
  assert.ok(![...f.temp.values.keys()].some(k => k.includes("chunk-")));
});

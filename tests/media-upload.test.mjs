import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import {
  createIntakeAPI as rawCreateIntakeAPI,
  intakeConfig,
  RECEIPT_STORE,
} from "../media-upload-service.mjs";
import { createUploadPage as rawCreateUploadPage } from "../netlify/functions/media-upload.mjs";
import { fingerprint, inspectPhoto, TRANSFER_LIMIT } from "../media-import.mjs";
import {
  intakeFixture,
  testEnv,
  testBuild,
  testRuntime,
  testSources,
  relationID,
} from "./media-upload-fixture.mjs";
const createIntakeAPI = (options) => {
  const handler = rawCreateIntakeAPI(options);
  return (request, context = testRuntime) => handler(request, context);
};
const createUploadPage = (options) => {
  const handler = rawCreateUploadPage(options);
  return (request, context = testRuntime) => handler(request, context);
};
const user = { id: "test-uploader", roles: ["uploader"] };
const request = (action, options = {}) =>
  new Request("https://preview.example/api/media-upload/" + action, options);
const photo = await sharp({
  create: { width: 12, height: 18, channels: 3, background: "#95401a" },
})
  .jpeg()
  .toBuffer();
function upload(
  bytes = photo,
  metadata = {},
  filename = "night.jpg",
  extra = {},
) {
  const form = new FormData();
  form.append(
    "photo",
    new Blob([bytes], { type: "application/octet-stream" }),
    filename,
  );
  form.append("metadata", JSON.stringify(metadata));
  return request("photo", {
    method: "POST",
    headers: { Origin: "https://preview.example", ...extra },
    body: form,
  });
}
const apiFor = (f, options = {}) =>
  createIntakeAPI({
    env: testEnv,
    build: testBuild,
    identity: async () => user,
    storeFactory: () => f.store,
    clientFactory: f.clientFactory,
    ...options,
  });

test("every intake data endpoint checks the verified preview user before body, store or Notion access", async () => {
  for (const action of [
    "options",
    "status?hash=" + fingerprint(photo),
    "photo",
  ])
    for (const identity of [
      async () => null,
      async () => ({
        id: "outsider",
        expiresAt: new Date(0),
        roles: ["Reviewer"],
        user_metadata: { roles: ["uploader"] },
      }),
    ]) {
      let touched = 0;
      const handler = createIntakeAPI({
        env: testEnv,
        build: testBuild,
        identity,
        storeFactory: () => {
          touched++;
          throw Error("store");
        },
        clientFactory: () => {
          touched++;
          throw Error("client");
        },
      });
      const response = await handler(
        request(action, {
          headers: {
            Authorization: "Bearer forged",
            Cookie: "nf_jwt=forged",
            "x-user-role": "uploader",
          },
        }),
      );
      assert.ok([401, 403].includes(response.status));
      assert.equal(touched, 0);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
    }
});
test("production, other branches and missing or production-like setup fail closed without fallback", async () => {
  const f = intakeFixture();
  for (const env of [
    { ...testEnv, CONTEXT: "production" },
    { ...testEnv, CONTEXT: "deploy-preview" },
    { ...testEnv, BRANCH: "main" },
  ])
    assert.equal(
      (
        await apiFor(f, {
          env,
          build: { ...testBuild, context: env.CONTEXT, branch: env.BRANCH },
        })(request("options"))
      ).status,
      404,
    );
  for (const env of [
    {
      CONTEXT: "branch-deploy",
      BRANCH: "feature/gallery",
      NOTION_TOKEN: undefined,
    },
    { ...testEnv, MEDIA_UPLOAD_TEST_NOTION_TOKEN: undefined },
    { ...testEnv, NOTION_TOKEN: testEnv.MEDIA_UPLOAD_TEST_NOTION_TOKEN },
    {
      ...testEnv,
      MEDIA_UPLOAD_TEST_SOURCES: JSON.stringify({
        media: "42d27987-1128-8191-877a-000bee6a2fef",
      }),
    },
  ]) {
    assert.equal(intakeConfig(env), null);
    assert.equal((await apiFor(f, { env })(request("options"))).status, 503);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(f.store.calls.length, 0);
  assert.equal(RECEIPT_STORE, "off-route-media-intake-test-v1");
});
test("upload validates origin, methods, source injection, related IDs and bounded bodies before writes", async () => {
  const f = intakeFixture(),
    handler = apiFor(f);
  assert.equal(
    (
      await handler(
        upload(photo, {}, "night.jpg", { Origin: "https://evil.example" }),
      )
    ).status,
    403,
  );
  assert.equal(
    (await handler(request("options", { method: "POST" }))).status,
    405,
  );
  assert.equal(
    (await handler(upload(photo, { source: "production" }))).status,
    400,
  );
  assert.equal(
    (
      await handler(
        upload(photo, { events: ["99999999-9999-4999-8999-999999999999"] }),
      )
    ).status,
    400,
  );
  assert.equal(
    (await handler(upload(Buffer.alloc(TRANSFER_LIMIT + 20000)))).status,
    413,
  );
  assert.equal(
    (
      await handler(
        upload(Buffer.from("<svg><script/></svg>"), {}, "pretend.jpg"),
      )
    ).status,
    400,
  );
  assert.equal(
    f.calls.some((c) => c.path === "pages" || c.path === "file_uploads"),
    false,
  );
});
test("verified image decoding rejects truncated, animated, oversize and unsupported bytes without resizing", async () => {
  assert.equal((await inspectPhoto(photo, "night.jpg")).type, "image/jpeg");
  await assert.rejects(inspectPhoto(photo.subarray(0, 30), "bad.jpg"));
  await assert.rejects(
    inspectPhoto(Buffer.alloc(TRANSFER_LIMIT + 1), "large.jpg"),
    (e) => e.status === 413,
  );
  await assert.rejects(inspectPhoto(Buffer.from("GIF89a"), "fake.png"));
  await assert.rejects(inspectPhoto(photo, "../night.jpg"));
});
test("real attachment requests create exactly one Draft with selected test relations and credit; duplicates preserve it", async () => {
  const f = intakeFixture(),
    handler = apiFor(f),
    metadata = {
      events: [relationID],
      artists: [relationID],
      posts: [relationID],
      credit: "Photo <crew>",
    };
  const options = await (await handler(request("options"))).json();
  assert.equal(options.options.events.length, 1);
  assert.equal(options.options.events[0].name, "Test <night> & friends");
  const result = await handler(upload(photo, metadata));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).state, "draft");
  assert.deepEqual(f.files, [photo]);
  assert.equal(f.rows.length, 1);
  const create = f.calls.find((c) => c.path === "pages");
  assert.equal(create.body.parent.data_source_id, testSources.media);
  assert.equal(create.body.properties.Status.status.name, "Draft");
  assert.equal(
    create.body.properties.Upload.files[0].file_upload.id,
    "upload-test",
  );
  assert.equal(
    create.body.properties.Events.relation[0].id,
    relationID.replaceAll("-", ""),
  );
  assert.equal(
    create.body.properties.Credit.rich_text[0].text.content,
    "Photo <crew>",
  );
  assert.ok(
    f.calls.every(
      (c) => c.headers.Authorization === "Bearer fake-isolated-test-token",
    ),
  );
  assert.equal(
    (await (await handler(upload(photo, metadata))).json()).state,
    "duplicate",
  );
  assert.equal(f.rows.length, 1);
  assert.equal(
    (await handler(upload(photo, { credit: "different" }))).status,
    409,
  );
  assert.equal(f.rows.length, 1);
  const status = await handler(request("status?hash=" + fingerprint(photo)));
  assert.equal((await status.json()).state, "draft");
  assert.equal(
    (
      await apiFor(f, {
        identity: async () => ({ id: "another-uploader", roles: ["uploader"] }),
      })(request("status?hash=" + fingerprint(photo)))
    ).status,
    404,
  );
});
test("concurrent copies cannot create two Drafts and retryable attachment errors can be retried", async () => {
  const f = intakeFixture(),
    handler = apiFor(f);
  f.failSend();
  const failed = await handler(upload());
  assert.equal(failed.status, 429);
  assert.equal(failed.headers.get("Retry-After"), "1");
  assert.equal(f.rows.length, 0);
  assert.equal((await handler(upload())).status, 200);
  assert.equal(f.rows.length, 1);
  const g = intakeFixture(),
    other = apiFor(g);
  await Promise.all([other(upload()), other(upload())]);
  assert.equal(g.rows.length, 1);
});
test("ambiguous page creation never blindly retries and a committed response-loss reconciles through the hash", async () => {
  const f = intakeFixture(),
    handler = apiFor(f);
  f.failCreate();
  assert.equal((await handler(upload())).status, 409);
  assert.equal((await handler(upload())).status, 409);
  assert.equal(f.calls.filter((c) => c.path === "pages").length, 1);
  const g = intakeFixture(),
    other = apiFor(g);
  g.ambiguousCreate();
  assert.equal((await other(upload())).status, 409);
  assert.equal((await (await other(upload())).json()).state, "duplicate");
  assert.equal(g.rows.length, 1);
});
test("private page exposes no public navigation link, disables unconfigured intake and uses the preview user without an Identity role", async () => {
  for (const [identity, expected] of [
    [async () => null, "signin"],
    [async () => ({ id: "viewer", roles: [] }), "ready"],
    [async () => user, "ready"],
  ]) {
    const html = await (
      await createUploadPage({ env: testEnv, build: testBuild, identity })(
        new Request("https://preview.example/media-upload/"),
      )
    ).text();
    assert.ok(html.includes('data-upload-mode="' + expected + '"'));
    assert.doesNotMatch(html, /<nav[^>]*>[\s\S]*?href="\/media-upload\//);
  }
  const response = await createUploadPage({
    env: { CONTEXT: "branch-deploy", BRANCH: "feature/gallery" },
    build: testBuild, identity: async () => user,
  })(new Request("https://preview.example/media-upload/"));
  const html = await response.text();
  assert.match(html, /Uploads are not activated/);
  assert.match(html, /<fieldset id="upload-fields" disabled>/);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.doesNotMatch(html, /fake-isolated-test-token|NOTION_TOKEN/);
  assert.equal(
    (
      await createUploadPage({
        env: { CONTEXT: "production", BRANCH: "main" },
        build: { ...testBuild, context: "production", branch: "main" },
      })(new Request("https://production.example/media-upload/"))
    ).status,
    404,
  );
  const source = await readFile("account-client.js", "utf8");
  assert.doesNotMatch(source, /signup\(/);
  assert.match(source, /processAccountCallback\(accountSDK/);
  assert.match(source, /completeAccountPassword\(\s*accountSDK/);
});

test("malformed isolated source configuration remains disabled", () => {
  for (const value of ["null", "[]", "true", "bad json"])
    assert.equal(
      intakeConfig({ ...testEnv, MEDIA_UPLOAD_TEST_SOURCES: value }),
      null,
    );
});

test("hosted scope uses bundled build metadata with no runtime BRANCH or CONTEXT", async () => {
  const req = (url) => new Request(url);
  const runtime = {
    user: testRuntime.user,
    deploy: { id: testBuild.deployId, context: "branch-deploy" },
    site: { id: testBuild.siteId },
  };
  const page = createUploadPage({
    env: {},
    build: testBuild,
    identity: async () => user,
  });
  for (const host of [
    "feature-gallery--off-route-presents.netlify.app",
    "fixture-deploy--off-route-presents.netlify.app",
  ]) {
    const response = await page(
      req("https://" + host + "/media-upload/"),
      runtime,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-intake-commit"), testBuild.commit);
    assert.match(await response.text(), /Uploads are not activated/);
  }
  for (const build of [
    { ...testBuild, context: "production", branch: "main" },
    { ...testBuild, branch: "other" },
    { ...testBuild, context: "deploy-preview" },
    { context: null, branch: null, siteId: null },
  ])
    assert.equal(
      (
        await createUploadPage({ env: testEnv, build })(
          req(
            "https://feature-gallery--off-route-presents.netlify.app/media-upload/",
          ),
          runtime,
        )
      ).status,
      404,
    );
  for (const context of [
    {},
    { deploy: { context: "production" } },
    { deploy: { id: "different-deploy", context: "branch-deploy" } },
    { site: { id: "other-project" } },
  ])
    assert.equal(
      (await page(req("https://preview.example/media-upload/"), context))
        .status,
      404,
    );
  const fake = intakeFixture(),
    env = { ...testEnv };
  delete env.BRANCH;
  delete env.CONTEXT;
  assert.equal(
    (await apiFor(fake, { env })(request("options"), runtime)).status,
    200,
  );
  assert.equal(
    (
      await apiFor(fake, { env, identity: async () => null })(
        request("options"),
        runtime,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await apiFor(fake, {
        env,
        identity: async () => ({ id: "bad", expiresAt: new Date(0) }),
      })(upload(), runtime)
    ).status,
    401,
  );
});

test("default uploader rejects team-only access and forged website credentials", async () => {
  const f = intakeFixture();
  const api = rawCreateIntakeAPI({ env: testEnv, build: testBuild, storeFactory: () => f.store, clientFactory: f.clientFactory });
  for (const headers of [{}, { authorization: "Bearer forged" }, { cookie: "nf_jwt=forged" }]) {
    assert.equal((await api(request("options", { headers }), testRuntime)).status, 401);
  }
  const page = rawCreateUploadPage({ env: testEnv, build: testBuild });
  const html = await (await page(new Request("https://preview.example/media-upload/"), testRuntime)).text();
  assert.match(html, /data-upload-mode="signin"/);
  assert.match(html, /href="\/sign-in\/"/);
  assert.equal(f.rows.length, 0);
});

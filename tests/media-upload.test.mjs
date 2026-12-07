import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createChunkAPI } from "../media-upload-chunks.mjs";
import { intakeConfig, RECEIPT_STORE } from "../media-upload-service.mjs";
import { createUploadPage as rawCreateUploadPage } from "../netlify/functions/media-upload.mjs";
import { intakeFixture, testEnv, testBuild, testRuntime } from "./media-upload-fixture.mjs";
const user = { id: "website-fixture" };
const createUploadPage = options => { const handler=rawCreateUploadPage(options); return (req, context=testRuntime)=>handler(req,context); };
const request = (action, method="GET") => new Request("https://preview.example/api/media-upload/chunks/"+action,{method});
const apiFor = (options={}) => createChunkAPI({env:testEnv,build:testBuild,identity:async()=>user,storeFactory:()=>({list:async function*(){yield {blobs:[]}},get:async()=>null,setJSON:async()=>{}}),...options});
test("invalid or production-like isolated configurations fail closed",async()=>{
  for(const env of [{}, {...testEnv,MEDIA_UPLOAD_TEST_NOTION_TOKEN:undefined}, {...testEnv,NOTION_TOKEN:testEnv.MEDIA_UPLOAD_TEST_NOTION_TOKEN}, {...testEnv,MEDIA_UPLOAD_TEST_SOURCES:JSON.stringify({media:"42d27987-1128-8191-877a-000bee6a2fef"})}]) {
    assert.equal(intakeConfig(env),null);
    assert.equal((await apiFor({env})(request("config"),testRuntime)).status,503);
  }
  assert.equal(RECEIPT_STORE,"off-route-media-intake-test-v1");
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
    (await apiFor({ env })(request("config"), runtime)).status,
    200,
  );
  assert.equal(
    (
      await apiFor({ env, identity: async () => null })(
        request("config"),
        runtime,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await apiFor({
        env,
        identity: async () => ({ id: "bad", expiresAt: new Date(0) }),
      })(request("start", "POST"), runtime)
    ).status,
    401,
  );
});

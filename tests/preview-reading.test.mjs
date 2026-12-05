import test from "node:test";
import assert from "node:assert/strict";
import {readPublished, contentStore, writableStore} from "../content-store.mjs";
import {publicCatalog, CATALOG_URL} from "../shared-catalog.mjs";
import {imageURL} from "../images.mjs";
import {createSite} from "../netlify/functions/site.mjs";
import publish from "../netlify/functions/publish-content.mjs";
import webhook from "../netlify/functions/notion-events.mjs";
import fixture from "./fixture.json" with {type:"json"};

test("all hosted preview contexts read fresh published content without opening storage", async t => {
  const content = structuredClone(fixture.content);
  content.events[0].image = "/content-images/0123456789abcdef01234567.webp";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, CATALOG_URL);
    assert.equal(options.cache, "no-store");
    assert.deepEqual(options.headers, {Accept:"application/json"});
    return Response.json(publicCatalog(content));
  });
  for (const contextName of ["branch-deploy", "deploy-preview"]) {
    const context = {deploy:{context:contextName}};
    let result = await readPublished(context);
    assert.equal(result.events[0].name, content.events[0].name);
    assert.ok(imageURL(result.events[0].image, 640).startsWith("https://off-route-presents.netlify.app/.netlify/images?"));
    content.events[0].name = "EDITED PUBLISHED EVENT";
    assert.equal((await readPublished(context)).events[0].name, "EDITED PUBLISHED EVENT");
    assert.throws(() => contentStore(context), /only on the production/);
    await assert.rejects(writableStore(context), /only on the production/);
    const response = await createSite()(new Request("https://preview.example/events/"), context);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /EDITED PUBLISHED EVENT/);
  }
});

test("runtime publishing handlers reject nonproduction before any external call", async t => {
  t.mock.method(globalThis, "fetch", () => {throw Error("Must not call Notion or storage");});
  for (const name of ["branch-deploy", "deploy-preview", "dev", undefined]) {
    const context = {deploy:{context:name}};
    for (const handler of [publish, webhook]) {
      const response = await handler(new Request("https://preview.example/publish", {method:"POST",body:"{}"}), context);
      assert.equal(response.status, 403);
    }
  }
});

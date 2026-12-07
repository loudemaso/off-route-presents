import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access } from "node:fs/promises";
import { readPublished, contentStore, writableStore } from "../content-store.mjs";
import site from "../netlify/functions/site.mjs";
import publish from "../netlify/functions/publish-content.mjs";
import webhook from "../netlify/functions/notion-events.mjs";
import { publicCatalog, CATALOG_URL } from "../shared-catalog.mjs";
import { previewContent } from "../preview-content.mjs";

for (const contextName of ["deploy-preview", "branch-deploy"]) {
  const context = { deploy: { context: contextName } };
  test(`${contextName} renders the unfiltered shared archive and associated pages without storage access`, async (t) => {
    t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, CATALOG_URL);
      assert.equal(options.cache, "no-store");
      return Response.json(publicCatalog(previewContent()));
    });
    const content = await readPublished(context);
    assert.equal(content.gallery.length, 6);
    for (const path of ["/gallery/", "/gallery/?events=event-1", "/gallery/?artists=artist-1", "/gallery/?posts=post-1",
      "/events/test-event/", "/artists/test-artist/", "/posts/test-post/"]) {
      const response = await site(new Request(`https://preview.example${path}`), context);
      assert.equal(response.status, 200, path);
      assert.match(await response.text(), /class="gallery-open"/, path);
    }
    for (const query of ["", "events=missing", "artists=missing", "posts=missing", "events=event-1&artists=missing"]) {
      const archive = await site(new Request(`https://preview.example/gallery/?${query}`), context);
      const html = await archive.text();
      assert.equal((html.match(/class="gallery-open"/g) || []).length, 6);
      assert.doesNotMatch(html, /gallery-filters|<select|Clear filters/);
    }
    assert.throws(() => contentStore(context), /only on the production/);
    await assert.rejects(writableStore(context), /only on the production/);
  });
}

test("runtime writers reject every nonproduction context before any external request", async (t) => {
  t.mock.method(globalThis, "fetch", () => { throw Error("External request attempted"); });
  process.env.PUBLISH_SECRET = "test-only";
  process.env.NOTION_WEBHOOK_SETUP_SECRET = "test-only";
  t.after(() => {
    delete process.env.PUBLISH_SECRET;
    delete process.env.NOTION_WEBHOOK_SETUP_SECRET;
  });
  for (const name of ["deploy-preview", "branch-deploy", "dev", "unknown", undefined]) {
    const context = name ? {deploy:{context:name}} : undefined;
    for (const [handler, path] of [[publish, "/publish"], [webhook, "/notion-events/test-only"]]) {
      const response = await handler(new Request(`https://preview.example${path}`, {
        method:"POST", headers:{"x-publish-secret":"test-only"},
        body:JSON.stringify({page_id:"11111111-1111-1111-1111-111111111111"}),
      }), context);
      assert.equal(response.status, 403);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
    }
  }
});

test("unknown runtime contexts fail closed instead of reading sample or production content", async () => {
  for (const name of ["dev", "unknown", undefined])
    await assert.rejects(readPublished({deploy:{context:name}}), /only on the production/);
});

test("builds do not copy a sample content library into any deploy", async () => {
  for (const context of ["deploy-preview", "branch-deploy", "production"]) {
    execFileSync(process.execPath, ["build.mjs"], {env:{...process.env, CONTEXT:context}});
    const sample = access("dist/Resources/Placeholders/season/copper-latch.webp");
    await assert.rejects(sample);
    await access("dist/Resources/Placeholders/forest-dance-floor.webp");
  }
});

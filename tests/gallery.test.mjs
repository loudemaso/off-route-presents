import test from "node:test";
import assert from "node:assert/strict";
import { galleryItems, videoEmbed } from "../gallery.mjs";
import { previewContent } from "../preview-content.mjs";
import { renderPage } from "../render.mjs";
import { readPublished, writableStore } from "../content-store.mjs";
import { publicCatalog } from "../shared-catalog.mjs";
test("gallery ordering and explicit associations", () => {
  const content = {
    gallery: [
      { id: "b", events: ["one"], order: 20 },
      { id: "a", events: ["one"], order: 10 },
      { id: "c", events: ["two"] },
    ],
  };
  assert.deepEqual(
    galleryItems(content, "events", "one").map((x) => x.id),
    ["a", "b"],
  );
});
test("provider URLs are constrained to supported embed hosts", () => {
  assert.equal(
    videoEmbed("https://youtu.be/abcdefghijk"),
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
  );
  assert.equal(
    videoEmbed("https://vimeo.com/123"),
    "https://player.vimeo.com/video/123",
  );
  assert.equal(
    videoEmbed("https://youtube.com.evil.test/watch?v=abcdefghijk"),
    null,
  );
});
test("preview reads shared public content and production storage writes remain gated", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json(publicCatalog(previewContent())));
  assert.equal(
    (await readPublished({ deploy: { context: "deploy-preview" } })).gallery
      .length,
    6,
  );
  await assert.rejects(
    writableStore({ deploy: { context: "deploy-preview" } }),
  );
});
test("detail galleries follow related cards and are capped at three", () => {
  const html = renderPage("/artists/test-artist/", previewContent(), "test");
  assert.equal((html.match(/class="gallery-open"/g) || []).length, 3);
  assert.ok(html.indexOf("Related posts") < html.indexOf("<h2>Gallery</h2>"));
  assert.match(html, /View full gallery \(6\)/);
});
test("gallery filtering rejects unpublished or unknown related pages", () => {
  const html = renderPage(
    "/gallery/",
    previewContent(),
    "test",
    new Date(),
    new URLSearchParams("events=missing"),
  );
  assert.doesNotMatch(html, /class="gallery-open"/);
});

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
test("detail galleries provide all related media with three initially visible", () => {
  for (const path of ["/events/test-event/", "/artists/test-artist/", "/posts/test-post/"]) {
    const content = previewContent();
    content.gallery.push({id:"unrelated",name:"Unrelated photograph",events:[],artists:[],posts:[]});
    const html = renderPage(path, content, "test");
    const section = html.split('<h2>Gallery</h2>')[1];
    const [initial, rest] = section.split('<details class="gallery-more">');
    assert.equal((initial.match(/class="gallery-open"/g) || []).length, 3);
    assert.equal((rest.match(/class="gallery-open"/g) || []).length, 3);
    assert.match(rest, /<summary>Show 3 more photos and videos<\/summary>/);
    assert.doesNotMatch(section, /Unrelated photograph|View full gallery|href="\/gallery\/\?/);
    assert.ok(html.indexOf("Related ") < html.indexOf("<h2>Gallery</h2>"));
    content.gallery = content.gallery.slice(0, 2);
    assert.doesNotMatch(renderPage(path, content, "test"), /<details/);
    content.gallery = [];
    assert.doesNotMatch(renderPage(path, content, "test"), /<h2>Gallery<\/h2>/);
  }
});

test("global gallery ignores every legacy query filter and has no selectors", () => {
  const content = previewContent();
  const all = renderPage("/gallery/", content, "test");
  assert.equal((all.match(/class="gallery-open"/g) || []).length, 6);
  assert.doesNotMatch(all, /gallery-filters|<select|Clear filters/);
  for (const query of ["events=event-1", "artists=artist-1", "posts=post-1", "events=missing", "events=missing&artists=artist-1"]) {
    assert.equal(renderPage("/gallery/", content, "test", new Date(), new URLSearchParams(query)), all);
  }
});

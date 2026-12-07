import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPage, sources } from "../notion.mjs";
import { ContentValidationError } from "../validation.mjs";
import { MemoryStore } from "./helpers.mjs";

const file = (url) => ({ type: "external", external: { url } });
function row(kind = "gallery", source, upload) {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    parent: { data_source_id: sources[kind] },
    properties: {
      Name: { title: [{ plain_text: "Media" }] },
      Slug: { rich_text: [{ plain_text: "media" }] },
      Upload: { files: upload ? [file(upload)] : [] },
      "Content Source URL": { url: source },
    },
  };
}
async function mockImages(t) {
  const bytes = await readFile("Resources/Placeholders/forest-dance-floor.webp");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    assert.ok(["https://media.example/upload.webp", "https://media.example/direct.webp", "https://media.example/cover.webp"].includes(String(url)), "Unexpected media request: " + url);
    return new Response(bytes);
  });
  return requests;
}

for (const source of ["https://youtu.be/abcdefghijk", "https://vimeo.com/123456"]) {
  test(`${source}: Upload is the only poster input and removed cover properties are never read`, async t => {
    const requests = await mockImages(t);
    const page = row("gallery", source, "https://media.example/upload.webp");
    Object.defineProperty(page.properties, "Cover Image", { get() { throw Error("Removed Gallery Cover Image was read"); } });
    Object.defineProperty(page.properties, "Image Alt", { get() { throw Error("Removed Gallery Image Alt was read"); } });
    Object.defineProperty(page.properties, "Caption", { get() { throw Error("Removed Gallery Caption was read"); } });
    Object.defineProperty(page, "cover", { get() { throw Error("Gallery page cover was read"); } });
    const item = await loadPage(page, new MemoryStore(), { blocks: [] });
    assert.ok(item.video); assert.match(item.image, /^\/content-images\//);
    assert.equal(item.alt, "Media");
    assert.equal(item.caption, "Media");
    assert.deepEqual(requests, ["https://media.example/upload.webp"]);
  });
  test(`${source}: no Upload keeps the video fallback even if a legacy cover is supplied`, async t => {
    const requests = await mockImages(t);
    const page = row("gallery", source);
    page.properties["Cover Image"] = { files: [file("https://media.example/cover.webp")] };
    page.cover = file("https://media.example/cover.webp");
    const item = await loadPage(page, new MemoryStore(), { blocks: [] });
    assert.ok(item.video); assert.equal(item.image, undefined); assert.deepEqual(requests, []);
  });
}

test("Gallery photos retain Upload precedence and direct image URL fallback", async t => {
  const requests = await mockImages(t);
  const item = await loadPage(row("gallery", "https://media.example/direct.webp", "https://media.example/upload.webp"), new MemoryStore(), { blocks: [] });
  assert.ok(item.image); assert.ok(!item.video);
  assert.deepEqual(requests, ["https://media.example/upload.webp"]);
  await loadPage(row("gallery", "https://media.example/direct.webp"), new MemoryStore(), { blocks: [] });
  assert.deepEqual(requests, ["https://media.example/upload.webp", "https://media.example/direct.webp"]);
});

test("Gallery cannot use a removed Cover Image or page cover as its photo", async t => {
  const requests = await mockImages(t);
  const page = row();
  page.properties["Cover Image"] = { files: [file("https://media.example/cover.webp")] };
  page.cover = file("https://media.example/cover.webp");
  await assert.rejects(loadPage(page, new MemoryStore(), { blocks: [] }), ContentValidationError);
  assert.deepEqual(requests, []);
});

test("unsupported or malformed recognizable videos never silently become uploaded photos", async t => {
  const requests = await mockImages(t);
  for (const source of ["https://www.youtube.com/watch?v=bad", "http://youtu.be/abcdefghijk", "https://youtube.com.evil.test/watch?v=abcdefghijk", "https://player.vimeo.com/video/123456", "https://www.tiktok.com/@artist/video/123", "https://media.example/clip.mp4"]) {
    await assert.rejects(loadPage(row("gallery", source, "https://media.example/upload.webp"), new MemoryStore(), { blocks: [] }), /supported YouTube or Vimeo/);
  }
  assert.deepEqual(requests, []);
});

test("direct non-image responses and invalid uploads fail image validation", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("not image bytes"));
  await assert.rejects(loadPage(row("gallery", "https://media.example/direct.webp"), new MemoryStore(), { blocks: [] }), /Image could not be read/);
  await assert.rejects(loadPage(row("gallery", "https://youtu.be/abcdefghijk", "https://media.example/upload.webp"), new MemoryStore(), { blocks: [] }), /Image could not be read/);
  await assert.rejects(loadPage(row("gallery", "http://media.example/direct.webp"), new MemoryStore(), { blocks: [] }), /HTTPS/);
});

test("Artists, Events and Posts retain their Cover Image and page-cover behavior", async t => {
  const requests = await mockImages(t);
  for (const kind of ["artists", "events", "posts"]) {
    const page = row(kind);
    page.properties["Image Alt"] = { rich_text: [{ plain_text: "Custom alt for " + kind }] };
    page.properties["Cover Image"] = { files: [file("https://media.example/cover.webp")] };
    const item = await loadPage(page, new MemoryStore(), { blocks: [] });
    assert.ok(item.image);
    assert.equal(item.alt, "Custom alt for " + kind);
    page.properties["Cover Image"].files = [];
    page.cover = file("https://media.example/cover.webp");
    assert.ok((await loadPage(page, new MemoryStore(), { blocks: [] })).image);
  }
  assert.equal(requests.length, 6);
});

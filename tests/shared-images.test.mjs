import test from "node:test";
import assert from "node:assert/strict";
import { imageURL } from "../images.mjs";
import { CONTENT_ORIGIN, publicCatalog } from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";
import fixture from "./fixture.json" with { type: "json" };

test("shared media derivatives use production CDN while preview navigation stays local", () => {
  const content = structuredClone(fixture.content);
  content.events[0].image = "/content-images/0123456789abcdef01234567.webp";
  const shared = publicCatalog(content).content;
  const url = imageURL(shared.events[0].image, 640);
  assert.ok(url.startsWith(CONTENT_ORIGIN + "/.netlify/images?"));
  assert.match(url, /url=%2Fcontent-images%2F/);
  assert.ok(imageURL("/Resources/Brand/off-route-white-wordmark.png", 192).startsWith("/.netlify/images?"));
  const html = renderPage("/events/", shared, "test");
  assert.match(html, /href="\/events\/test-event\/"/);
  assert.ok(html.includes(CONTENT_ORIGIN + "/.netlify/images?url=%2Fcontent-images%2F"));
});

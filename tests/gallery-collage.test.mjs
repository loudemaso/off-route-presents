import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderPage } from "../render.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";

test("main Gallery is an ordered image-only collage with intrinsic dimensions and accessible names",()=>{
  const content=collageFixture();const html=renderPage("/gallery/",content,"test");
  assert.match(html, /<h1>Relive the moment<\/h1>/);
  assert.match(html, /class="gallery-collage"/);
  assert.doesNotMatch(html, /<figcaption>|class="gallery-grid"|Cover only/);
  assert.equal((html.match(/class="gallery-open"/g)||[]).length,9);
  for(const item of content.gallery.slice(0,8)) {
    assert.ok(html.includes(`aria-label="Open ${item.name}"`));
    assert.ok(html.includes(`alt="${item.name}"`));
    assert.ok(html.includes(`width="${item.imageWidth}" height="${item.imageHeight}"`));
    assert.ok(html.includes(`data-credit="${item.credit}"`));
  }
  assert.ok(html.indexOf('Open Photograph 1')<html.indexOf('Open Photograph 2'));
  assert.match(html,/data-video="https:\/\/player.vimeo.com\/video\/123"/);
  assert.match(html,/class="video-poster">Play video/);
  const detail=renderPage("/artists/test-artist/",content,"test");
  assert.match(detail,/class="gallery-collage"/);
  assert.doesNotMatch(detail,/<figcaption>|class="gallery-grid"/);
});

test("shared Gallery CSS preserves natural ratios at every breakpoint",async()=>{
  const css=await readFile("styles.css","utf8");
  assert.match(css,/\.gallery-open img \{[^}]*height: auto;[^}]*aspect-ratio: auto var\(--gallery-ratio\);[^}]*object-fit: contain;/);
  assert.match(css,/@media \(max-width: 540px\) \{\s*\.gallery-collage \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css,/\.gallery-open:focus-visible/);
  assert.doesNotMatch(css,/\.gallery-grid/);
});

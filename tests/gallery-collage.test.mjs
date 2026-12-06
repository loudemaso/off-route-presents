import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderPage } from "../render.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";

test("main Gallery is an ordered image-only collage with intrinsic dimensions and accessible names",()=>{
  const content=collageFixture();const html=renderPage("/gallery/",content,"test");
  assert.match(html, /<h1>Gallery\.<\/h1>/);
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
  assert.match(detail,/class="gallery-grid"/);
  assert.match(detail,/<figcaption>Photograph 1<small>Photographer 1<\/small><\/figcaption>/);
  assert.doesNotMatch(detail,/gallery-collage/);
});

test("archive CSS preserves natural ratios at every breakpoint without affecting detail grids",async()=>{
  const css=await readFile("styles.css","utf8");
  assert.match(css,/\.gallery-collage \.gallery-open img \{[^}]*height: auto;[^}]*aspect-ratio: auto;[^}]*object-fit: contain;/);
  assert.match(css,/@media \(max-width: 540px\) \{\s*\.gallery-collage \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css,/\.gallery-open:focus-visible/);
  assert.match(css,/\.gallery-open img \{[^}]*aspect-ratio: 4\/3;[^}]*object-fit: cover;/);
});

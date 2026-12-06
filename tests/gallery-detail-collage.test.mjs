import test from "node:test";
import assert from "node:assert/strict";
import { gallerySection } from "../gallery.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";

for(const kind of ["events","artists","posts"]) {
  test(`${kind} detail gallery uses full-ratio image-only collage before and after disclosure`,()=>{
    const content=collageFixture(),item=content[kind][0];
    content.gallery[1][kind]=[item.id];
    const html=gallerySection(content,kind,item);
    const [initial,rest]=html.split('<details class="gallery-more">');
    assert.equal((initial.match(/class="gallery-open"/g)||[]).length,3);
    assert.equal((rest.match(/class="gallery-open"/g)||[]).length,5);
    assert.match(rest,/<summary>Show 5 more photos and videos<\/summary>/);
    assert.equal((html.match(/class="gallery-collage"/g)||[]).length,2);
    assert.doesNotMatch(html,/<figcaption>|gallery-grid|Cover only|loading="eager"|fetchpriority/);
    for(const media of content.gallery.slice(0,8)) {
      assert.ok(html.includes(`aria-label="Open ${media.name}"`));
      assert.ok(html.includes(`alt="${media.name}"`));
      assert.ok(html.includes(`width="${media.imageWidth}" height="${media.imageHeight}"`));
      assert.ok(html.includes(`data-credit="${media.credit}"`));
    }
    assert.match(html,/gallery-related-template/);
    assert.match(html,/data-video="https:\/\/player.vimeo.com\/video\/123"/);
  });
}

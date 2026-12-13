import test from "node:test";
import assert from "node:assert/strict";
import { gallerySection } from "../gallery.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";

for(const kind of ["events","artists","posts"]) {
  test(`${kind} detail gallery directly shows every related item in one full-ratio image-only collage`,()=>{
    const content=collageFixture(),item=content[kind][0];
    content.gallery[1][kind]=[item.id];
    content.gallery[4].hideFromGallery=true;
    content.gallery.find(media=>media.id==="cover")[kind]=[item.id];
    content.gallery.push({id:"unrelated",name:"Unrelated media",image:"/unrelated.webp",[kind]:["other-page"]});
    const html=gallerySection(content,kind,item);
    assert.equal((html.match(/class="gallery-open"/g)||[]).length,9);
    assert.equal((html.match(/class="gallery-collage"/g)||[]).length,1);
    assert.doesNotMatch(html, /<details|<summary|Show .* more photos|Unrelated media|<figcaption>|gallery-grid|loading="eager"|fetchpriority/);
    assert.match(html,/Open Cover only/);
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

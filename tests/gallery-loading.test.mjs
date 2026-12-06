import test from "node:test";
import assert from "node:assert/strict";
import { galleryGrid } from "../gallery.mjs";
import { imageTag } from "../images.mjs";
import { createSite } from "../netlify/functions/site.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";
const tags=html=>html.match(/<img\b[^>]*>/g)||[];
const posterless={id:"video",name:"Video",video:"https://player.vimeo.com/video/123"};

test("main Gallery eagerly loads only its first two image tiles with one high priority",async()=>{
  const content=collageFixture();
  const site=createSite({readContent:async()=>content});
  const response=await site(new Request("https://preview.example/gallery/"));
  const html=(await response.text()).split('<div class="gallery-collage">')[1].split('</section>')[0];
  const images=tags(html);
  assert.equal(images.length,8);
  assert.match(images[0],/loading="eager"/);
  assert.match(images[0],/fetchpriority="high"/);
  assert.match(images[1],/loading="eager"/);
  assert.doesNotMatch(images[1],/fetchpriority/);
  for(const image of images.slice(2)) {
    assert.match(image,/loading="lazy"/);
    assert.doesNotMatch(image,/fetchpriority/);
  }
  assert.equal((html.match(/fetchpriority="high"/g)||[]).length,1);
  assert.match(images[0],/width="800" height="600"/);
  assert.match(images[0],/alt="Photograph 1"/);
  assert.match(images[0],/400w, .*800w, .*1280w/);
});

test("posterless videos do not spend the budget or promote images beyond the first three tiles",()=>{
  const [a,b]=collageFixture().gallery;
  let images=tags(galleryGrid([posterless,a,b],{archive:true}));
  assert.ok(images.every(image=>image.includes('loading="eager"')));
  assert.equal(images.filter(image=>image.includes('fetchpriority="high"')).length,1);
  images=tags(galleryGrid([posterless,posterless,a,b],{archive:true}));
  assert.match(images[0],/loading="eager"/);
  assert.match(images[1],/loading="lazy"/);
  images=tags(galleryGrid([posterless,posterless,posterless,a,b],{archive:true}));
  assert.ok(images.every(image=>image.includes('loading="lazy"')));
  assert.ok(images.every(image=>!image.includes('fetchpriority')));
  assert.equal(tags(galleryGrid([posterless],{archive:true})).length,0);
  images=tags(galleryGrid([{...a,video:posterless.video},b],{archive:true}));
  assert.match(images[0],/loading="eager"[^>]*fetchpriority="high"/);
});

test("detail-page Gallery grids retain lazy images and existing image helper defaults stay intact",()=>{
  const images=tags(galleryGrid(collageFixture().gallery.slice(0,8)));
  assert.ok(images.every(image=>image.includes('loading="lazy"')));
  assert.ok(images.every(image=>!image.includes('fetchpriority')));
  const item={image:"/test.webp",alt:"Test"};
  assert.match(imageTag(item,{eager:true}),/loading="eager"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(imageTag(item),/fetchpriority/);
  assert.doesNotMatch(imageTag(item,{eager:true,highPriority:false}),/fetchpriority/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { relatedMedia, galleryGrid } from "../gallery.mjs";
import { createSite } from "../netlify/functions/site.mjs";
import { collageFixture } from "./gallery-collage-fixture.mjs";

test("Related panel resolves this Media's published destinations and every generated route is reachable",async()=>{
  const content=collageFixture(),item=content.gallery[0];
  const html=relatedMedia(item,content);
  for(const label of ["Events","Posts","Artists"]) assert.ok(html.includes('<h3>'+label+'</h3>'));
  assert.doesNotMatch(html,/missing-event/);
  const links=[...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(links.length,6);
  const site=createSite({readContent:async()=>content});
  for(const link of links) assert.equal((await site(new Request('https://preview.example'+link))).status,200,link);
  assert.equal(relatedMedia(content.gallery[1],content),"");
  assert.equal(relatedMedia({events:["draft-not-in-published-catalog"]},content),"");
  assert.equal(relatedMedia(item,undefined),"");
  const tiles=galleryGrid([item,content.gallery[1]],{archive:true,content});
  assert.equal((tiles.match(/<template /g)||[]).length,1);
  assert.doesNotMatch(tiles,/<figcaption>/);
});

test("Related links reject unsafe slugs and safely render both encoded and plain titles",()=>{
  const item={events:["safe","raw","bad","empty","path"]};
  const content={events:[
    {id:"safe",slug:"safe-event",name:"A &amp; B &lt;Live&gt;"},
    {id:"raw",slug:"raw-event",name:'<img src=x onerror="alert(1)">'},
    {id:"bad",slug:'javascript:alert(1)',name:"Unsafe destination"},
    {id:"empty",slug:"empty",name:""},
    {id:"path",slug:'../../private',name:"Traversal"},
  ]};
  const html=relatedMedia(item,content);
  assert.match(html,/A &amp; B &lt;Live&gt;/);
  assert.doesNotMatch(html,/&amp;amp;|<img|javascript:|Traversal|Unsafe destination/);
  assert.match(html,/&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.equal((html.match(/<a /g)||[]).length,2);
});

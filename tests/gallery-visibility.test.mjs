import test from "node:test";
import assert from "node:assert/strict";
import {galleryItems} from "../gallery.mjs";
test("archive checkbox does not change Display Order and newest-created sorting and ignores obsolete cover flags",()=>{
  const content={gallery:[
    {id:"old",created:"2026-01-01",events:["event"]},
    {id:"new",created:"2026-12-01",events:["event"]},
    {id:"hidden",created:"2026-12-05",hideFromGallery:true,events:["event"]},
    {id:"ordered",created:"2020-01-01",order:5,events:["event"]},
    {id:"cover",created:"2026-12-06",order:0,galleryVisible:false,events:["event"]},
  ]};
  assert.deepEqual(galleryItems(content).map(i=>i.id),["cover","ordered","new","old"]);
  assert.deepEqual(galleryItems(content,"events","event").map(i=>i.id),["cover","ordered","hidden","new","old"]);
});

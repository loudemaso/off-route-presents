import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { createPublishedCatalog } from "../netlify/functions/published-catalog.mjs";
import site from "../netlify/functions/site.mjs";
import { sources } from "../notion.mjs";
import { galleryItems } from "../gallery.mjs";
import { resolveCoverMedia } from "../cover-media.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { CATALOG_URL } from "../shared-catalog.mjs";
import { previewContent } from "../preview-content.mjs";
import { MemoryStore } from "./helpers.mjs";

test("Hide from Gallery flows through the future publisher/catalog and hides only the main archive",async t=>{
  const bytes=await readFile("Resources/Placeholders/forest-dance-floor.webp");
  const store=new MemoryStore(), content=previewContent();content.gallery=[];
  const records={};
  for(const kind of ["events","artists","posts"])for(const item of content[kind])records[item.id]={id:item.id,kind,item,revision:"2026-12-01T00:00:00Z"};
  await store.setJSON(PUBLISHED_KEY,{version:1,records});
  const read=async()=>snapshotContent(await store.get(PUBLISHED_KEY));
  const catalog=createPublishedCatalog({readContent:read});
  const text=value=>[{plain_text:value}],id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const current={id,parent:{data_source_id:sources.gallery},created_time:"2026-10-01T00:00:00Z",last_edited_time:"2026-12-06T00:00:00Z",properties:{
    Name:{title:text("Archive visibility fixture")},Slug:{rich_text:text("visibility-fixture")},Status:{status:{name:"Published"}},
    Upload:{files:[{type:"external",external:{url:"https://media.example/visibility.webp"}}]},
    Events:{relation:[{id:"event-1"}]},Artists:{relation:[{id:"artist-1"}]},Posts:{relation:[{id:"post-1"}]},
  }};
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url===CATALOG_URL){assert.equal(options.cache,"no-store");return catalog(new Request(url),{deploy:{context:"production"}});}
    assert.equal(String(url),"https://media.example/visibility.webp");return new Response(bytes);
  });
  const publish=createPublisher({authorize:()=>true,openStore:async()=>store,fetchPage:async()=>structuredClone(current),prepare:async()=>({blocks:[],fingerprint:JSON.stringify(current)}),updatePage:()=>{throw Error("No Notion writes");}});
  const req=()=>new Request("https://fake.example/publish",{method:"POST",body:JSON.stringify({page_id:id})});
  const render=async path=>(await site(new Request("https://preview.example"+path),{deploy:{context:"branch-deploy"}})).text();
  const update=async()=>{current.last_edited_time=new Date(Date.parse(current.last_edited_time)+60000).toISOString();assert.equal((await publish(req())).status,200);};
  await update();
  assert.match(await render("/gallery/"),/Open Archive visibility fixture/);
  let saved=(await read()).gallery[0];
  assert.equal(saved.hideFromGallery,false);
  assert.equal(saved.created,"2026-10-01T00:00:00Z","created is Notion creation time, never last edit/publish time");
  current.properties["Hide from Gallery"]={checkbox:true};await update();
  assert.doesNotMatch(await render("/gallery/"),/Open Archive visibility fixture/);
  for(const path of ["/events/test-event/","/artists/test-artist/","/posts/test-post/"])
    assert.match(await render(path),/Open Archive visibility fixture/);
  const serialized=await(await catalog(new Request(CATALOG_URL),{deploy:{context:"production"}})).json();
  assert.equal(serialized.content.gallery[0].hideFromGallery,true,"catalog must retain the item and flag for detail pages");
  const cover=await resolveCoverMedia({properties:{"Cover Media":{relation:[{id}]}}},store,{sourceID:sources.gallery,fetchPage:async()=>structuredClone(current)});
  assert.ok(cover?.image,"main-archive visibility must not disable cover use");
  current.properties["Hide from Gallery"].checkbox=false;await update();
  assert.match(await render("/gallery/"),/Open Archive visibility fixture/);
  current.properties["Media Purpose"]={select:{name:"Cover only"}};await update();
  assert.doesNotMatch(await render("/gallery/"),/Open Archive visibility fixture/);
  assert.doesNotMatch(await render("/events/test-event/"),/Open Archive visibility fixture/);
  assert.ok(await resolveCoverMedia({properties:{"Cover Media":{relation:[{id}]}}},store,{sourceID:sources.gallery,fetchPage:async()=>structuredClone(current)}));
  delete current.properties["Media Purpose"];
  for(const status of ["Draft","Archived"]){current.properties.Status.status.name=status;await update();assert.equal((await read()).gallery.length,0);}
});

test("archive checkbox does not change Display Order and newest-created sorting or purpose separation",()=>{
  const content={gallery:[
    {id:"old",created:"2026-01-01",events:["event"]},
    {id:"new",created:"2026-12-01",events:["event"]},
    {id:"hidden",created:"2026-12-05",hideFromGallery:true,events:["event"]},
    {id:"ordered",created:"2020-01-01",order:5,events:["event"]},
    {id:"cover",created:"2026-12-06",order:0,galleryVisible:false,events:["event"]},
  ]};
  assert.deepEqual(galleryItems(content).map(i=>i.id),["ordered","new","old"]);
  assert.deepEqual(galleryItems(content,"events","event").map(i=>i.id),["ordered","hidden","new","old"]);
});

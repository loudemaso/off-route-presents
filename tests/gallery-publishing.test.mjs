import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createPublisher} from "../netlify/functions/publish-content.mjs";
import {createPublishedCatalog} from "../netlify/functions/published-catalog.mjs";
import {sources} from "../notion.mjs";
import {PUBLISHED_KEY, snapshotContent} from "../published-content.mjs";
import {MemoryStore} from "./helpers.mjs";

test("Gallery publishes images and videos, updates placement, and unpublishes through shared catalog", async t => {
  assert.equal(sources.gallery, "42d27987-1128-8191-877a-000bee6a2fef");
  const bytes=await readFile("Resources/Placeholders/forest-dance-floor.webp");
  const previous=process.env.NOTION_TOKEN;
  process.env.NOTION_TOKEN="test-only";
  t.after(()=>{if(previous===undefined)delete process.env.NOTION_TOKEN;else process.env.NOTION_TOKEN=previous;});
  t.mock.method(globalThis,"fetch",async url=>{
    if(String(url).includes("api.notion.com/v1/blocks/"))return Response.json({results:[],has_more:false});
    assert.equal(String(url),"https://media.example/photo.webp");
    return new Response(bytes);
  });
  const store=new MemoryStore();
  await store.setJSON(PUBLISHED_KEY,{version:1,records:{}});
  const text=value=>[{plain_text:value}];
  const id="11111111-1111-1111-1111-111111111111";
  const current={id,parent:{data_source_id:sources.gallery},created_time:"2026-12-05T00:00:00Z",last_edited_time:"2026-12-05T01:00:00Z",properties:{
    Name:{title:text("Gallery photo")},Slug:{rich_text:text("gallery-photo")},Status:{status:{name:"Draft"}},
    Upload:{files:[{type:"external",external:{url:"https://media.example/photo.webp"}}]},
    "Image Alt":{rich_text:text("An audience at a show")},Caption:{rich_text:text("Show photo")},Credit:{rich_text:text("Off Route")},
    "Display Order":{number:20},Events:{relation:[{id:"event-1"}]},Artists:{relation:[{id:"artist-1"}]},Posts:{relation:[{id:"post-1"}]},
  }};
  const publish=createPublisher({authorize:()=>true,fetchPage:async()=>structuredClone(current),openStore:async()=>store});
  const req=()=>new Request("https://example.com/publish",{method:"POST",body:JSON.stringify({page_id:id})});
  const read=async()=>snapshotContent(await store.get(PUBLISHED_KEY));
  await publish(req()); assert.equal((await read()).gallery.length,0);
  current.properties.Status.status.name="Published";
  current.last_edited_time="2026-12-05T01:01:00Z";
  assert.equal((await (await publish(req())).json()).published,true);
  let item=(await read()).gallery[0];
  assert.match(item.image,/^\/content-images\//);assert.ok(item.imageWidth>0);
  assert.deepEqual(item.events,["event-1"]);assert.deepEqual(item.artists,["artist-1"]);assert.deepEqual(item.posts,["post-1"]);assert.equal(item.order,20);
  const api=createPublishedCatalog({readContent:read});
  let catalog=await (await api(new Request("https://example.com/api/published-content"),{deploy:{context:"production"}})).json();
  assert.equal(catalog.content.gallery.length,1);assert.match(catalog.content.gallery[0].image,/^https:\/\/off-route-presents.netlify.app\/content-images\//);
  current.last_edited_time="2026-12-05T01:02:00Z";
  current.properties["Display Order"].number=10;current.properties.Events.relation=[{id:"event-2"}];
  await publish(req());item=(await read()).gallery[0];assert.equal(item.order,10);assert.deepEqual(item.events,["event-2"]);
  current.last_edited_time="2026-12-05T01:03:00Z";
  current.properties["Content Source URL"]={url:"https://youtu.be/abcdefghijk"};
  await publish(req());item=(await read()).gallery[0];assert.match(item.video,/youtube-nocookie.com/);assert.ok(item.image);
  current.last_edited_time="2026-12-05T01:04:00Z";
  current.properties.Upload.files=[];current.properties["Content Source URL"].url="https://vimeo.com/123456";
  await publish(req());item=(await read()).gallery[0];assert.equal(item.video,"https://player.vimeo.com/video/123456");assert.equal(item.image,undefined);
  current.last_edited_time="2026-12-05T01:05:00Z";
  current.properties["Content Source URL"].url=null;
  const invalid=await (await publish(req())).json();assert.equal(invalid.published,false);assert.equal((await read()).gallery[0].video,item.video);
  current.last_edited_time="2026-12-05T01:06:00Z";
  current.properties.Status.status.name="Archived";
  await publish(req());assert.equal((await read()).gallery.length,0);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { sources } from "../notion.mjs";
import { PUBLISHED_KEY, publishRecord, snapshotContent, emptyContent } from "../published-content.mjs";
import { publicCatalog } from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";
import { MemoryStore } from "./helpers.mjs";

const hero = content => renderPage("/", content, "test").match(/<img class="crowd"[^>]+>/)[0];
const flag = "Homepage Banner";
const fallback = /forest-dance-floor/;

async function setup(t) {
  const bytes = await readFile("Resources/Placeholders/forest-dance-floor.webp");
  t.mock.method(globalThis,"fetch", async url => {
    assert.equal(url.hostname, "media.example");
    return new Response(Buffer.concat([bytes,Buffer.from(url.pathname)]));
  });
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, {version:1,records:{}});
  const rows = new Map();
  const writes = [];
  let fail = false;
  const publish = createPublisher({
    authorize: () => true, openStore: async () => store,
    fetchPage: async id => structuredClone(rows.get(id)),
    prepare: async row => ({blocks:[],fingerprint:JSON.stringify(row.properties)}),
    updatePage: async (id, properties) => {
      assert.deepEqual(properties,{[flag]:{checkbox:false}});
      if (fail) throw Error("write interrupted");
      writes.push(id);
      Object.assign(rows.get(id).properties,properties);
    },
  });
  function photo(letter) {
    const id = letter.repeat(32);
    const row = {id,parent:{data_source_id:sources.gallery},properties:{
      Name:{title:[{plain_text:"Photo "+letter}]},Slug:{rich_text:[{plain_text:letter}]},
      Status:{status:{name:"Published"}},[flag]:{checkbox:true},
      "Content Source URL":{url:"https://media.example/"+letter+".webp"},
    }};
    rows.set(id,row);
    return row;
  }
  async function send(row,minute) {
    row.last_edited_time = new Date(minute*60000).toISOString();
    const response = await publish(new Request("https://example.com/publish",{
      method:"POST",body:JSON.stringify({page_id:row.id}),
    }));
    assert.equal(response.status,200);
  }
  const read = async () => snapshotContent(await store.get(PUBLISHED_KEY));
  return {photo,send,read,writes,failWrites:value=>{fail=value;}};
}

test("switching a hidden banner clears only the previous selection and preserves responsive markup",async t=>{
  const {photo,send,read,writes}=await setup(t);
  const a=photo("a"), b=photo("b");
  await send(a,1);
  assert.match(hero(await read()),/Photo a/);
  b.properties["Hide from Gallery"]={checkbox:true};
  await send(b,2);
  assert.deepEqual(writes,[a.id]);
  await send(a,3); // callback from the automatic uncheck
  const content=await read();
  assert.deepEqual(content.gallery.filter(i=>i.homepageBanner).map(i=>i.id),[b.id]);
  assert.doesNotMatch(renderPage("/gallery/",content,"test"),/Photo b/);
  for(const c of [content,publicCatalog(content).content]){
    const img=hero(c);
    assert.match(img,/Photo b/);
    assert.match(img,/1920w/);
    assert.match(img,/fetchpriority="high"/);
    assert.match(img,/loading="eager"/);
  }
  b.properties["Content Source URL"].url="https://media.example/new.webp";
  await send(b,4);
  assert.notEqual(hero(await read()),hero(content));
  b.properties[flag].checkbox=false;
  await send(b,5);
  assert.match(hero(await read()),fallback);
});

test("draft, archived and video records cannot supply banners, even with posters",async t=>{
  const {photo,send,read}=await setup(t);
  const row=photo("a");
  for(const [i,status] of ["Draft","Published","Archived"].entries()){
    row.properties.Status.status.name=status;
    await send(row,i+1);
    assert.match(hero(await read()),status==="Published"?/Photo a/:fallback);
  }
  row.properties.Status.status.name="Published";
  row.properties.Upload={files:[{type:"external",external:{url:"https://media.example/poster.webp"}}]};
  row.properties["Content Source URL"].url="https://youtu.be/abcdefghijk";
  await send(row,4);
  assert.ok((await read()).gallery[0].video);
  assert.match(hero(await read()),fallback);
});

test("failed Notion cleanup retries on webhook redelivery without displaying two banners",async t=>{
  const {photo,send,read,writes,failWrites}=await setup(t);
  const a=photo("a"), b=photo("b");
  await send(a,1);
  failWrites(true);
  await assert.rejects(send(b,2),/write interrupted/);
  assert.match(hero(await read()),/Photo b/);
  failWrites(false);
  await send(b,2);
  await send(b,2);
  assert.deepEqual(writes,[a.id]);
});

test("concurrent or delayed webhooks select the newest photo regardless of arrival order",async()=>{
  const store=new MemoryStore();
  await store.setJSON(PUBLISHED_KEY,{version:1,records:{}});
  const save=(id,revision)=>publishRecord(store,{id,kind:"gallery",revision,
    item:{id,slug:id,image:"/"+id+".webp",homepageBanner:true}});
  await Promise.all([save("b","002"),save("c","003")]);
  await save("a","001");
  const content=snapshotContent(await store.get(PUBLISHED_KEY));
  assert.deepEqual(content.gallery.filter(i=>i.homepageBanner).map(i=>i.id),["c"]);
  assert.doesNotMatch(JSON.stringify(publicCatalog(content)),/clearBanner/);
});

test("all eleven previously excluded photos become visible without a content rewrite",()=>{
  const gallery=Array.from({length:11},(_,i)=>({id:String(i),name:"Photo "+i,
    image:"/"+i+".webp",galleryVisible:false,homepageBanner:i<2}));
  const content={...emptyContent(),gallery};
  assert.equal(publicCatalog(content).content.gallery.length,11);
  assert.equal(renderPage("/gallery/",content,"test").match(/class="gallery-open"/g).length,11);
  assert.equal(hero(content),hero({...content,gallery:gallery.toReversed()}));
});

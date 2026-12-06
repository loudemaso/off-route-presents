import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveCoverMedia } from "../cover-media.mjs";
import { sources, loadPage } from "../notion.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { publicCatalog, CATALOG_URL } from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";
import site from "../netlify/functions/site.mjs";
import { MemoryStore } from "./helpers.mjs";

const mediaID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const image = { image: "/content-images/0123456789abcdef01234567.webp", imageWidth: 100, imageHeight: 75 };
const relation = () => ({ properties: { "Cover Media": { relation: [{ id: mediaID }] } } });
const mediaPage = () => ({ id: mediaID, parent: { data_source_id: sources.gallery }, properties: { Status: { status: { name: "Published" } } } });
async function savedMedia() {
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, { version: 1, records: { [mediaID]: { id: mediaID, kind: "gallery", item: { id: mediaID, ...image } } } });
  await store.set("media/0123456789abcdef01234567.webp", new Uint8Array([1]));
  return store;
}

test("Cover Media reuses only a published persisted image, including cover-only records", async () => {
  const store = await savedMedia();
  const before = structuredClone(store.values);
  assert.deepEqual(await resolveCoverMedia(relation(), store, { sourceID: sources.gallery, fetchPage: async id => {
    assert.equal(id, mediaID); return mediaPage();
  } }), image);
  assert.deepEqual(store.values, before);
});

test("Cover Media rejects Drafts, inaccessible, deleted, wrong-source and unusable references", async () => {
  for (const change of [
    page => { page.properties.Status.status.name = "Draft"; },
    page => { delete page.properties.Status; },
    page => { page.archived = true; },
    page => { page.in_trash = true; },
    page => { page.parent.data_source_id = sources.artists; },
    page => { page.id = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"; },
  ]) {
    const page = mediaPage(); change(page);
    const store = await savedMedia(); store.calls = [];
    assert.equal(await resolveCoverMedia(relation(), store, {sourceID:sources.gallery,fetchPage:async()=>page}), null);
    assert.equal(store.calls.length, 0, "unapproved references cannot read media storage");
  }
  for (const status of [403, 404, 429, 500])
    assert.equal(await resolveCoverMedia(relation(), await savedMedia(), {sourceID:sources.gallery,fetchPage:async()=>{throw Error("Notion " + status);}}), null);
  for (const property of [undefined, {relation:[]}, {relation:[{id:mediaID},{id:mediaID}]}, {has_more:true,relation:[{id:mediaID}]}, {relation:[{id:"../invalid"}]}]) {
    assert.equal(await resolveCoverMedia({properties:{"Cover Media":property}}, await savedMedia(), {sourceID:sources.gallery,fetchPage:()=>{throw Error("must not fetch");}}), null);
  }
  for (const mutate of [
    s => { s.records[mediaID].item = null; },
    s => { s.records[mediaID].kind = "artists"; },
    s => { s.records[mediaID].item.video = "https://player.vimeo.com/video/123"; },
    s => { s.records[mediaID].item.image = "https://private.example/raw-upload"; },
    s => { s.records[mediaID].item.imageWidth = 0; },
    s => { delete s.records[mediaID]; },
    s => { s.version = 0; },
  ]) {
    const store = await savedMedia(); const snapshot = await store.get(PUBLISHED_KEY); mutate(snapshot); await store.setJSON(PUBLISHED_KEY,snapshot);
    assert.equal(await resolveCoverMedia(relation(),store,{sourceID:sources.gallery,fetchPage:async()=>mediaPage()}),null);
  }
  const missing = await savedMedia(); await missing.delete("media/0123456789abcdef01234567.webp");
  assert.equal(await resolveCoverMedia(relation(),missing,{sourceID:sources.gallery,fetchPage:async()=>mediaPage()}),null);
  assert.equal(await resolveCoverMedia(relation(),{get:async()=>{throw Error("storage unavailable");}},{sourceID:sources.gallery,fetchPage:async()=>mediaPage()}),null);
});

test("future publisher resolves central covers, falls back safely and keeps cover-only media out of real preview galleries", async t => {
  process.env.NOTION_TOKEN = "fake-test-only"; t.after(()=>delete process.env.NOTION_TOKEN);
  const bytes = await readFile("Resources/Placeholders/forest-dance-floor.webp");
  const legacyBytes = Buffer.concat([bytes, Buffer.from([1])]);
  const store = new MemoryStore(); await store.setJSON(PUBLISHED_KEY,{version:1,records:{}});
  const text = value => [{plain_text:value}];
  const rows = {};
  const source = { ...mediaPage(), last_edited_time:"2026-12-06T00:00:00Z", properties:{
    Name:{title:text("Central cover")},Slug:{rich_text:text("central-cover")},Status:{status:{name:"Published"}},
    Upload:{files:[{type:"external",external:{url:"https://media.example/central.webp"}}]},
    "Media Purpose":{select:{name:"Cover only"}},
    Events:{relation:[{id:"11111111-1111-1111-1111-111111111111"}]},
  } };
  rows[mediaID] = source;
  for (const [index,kind] of ["events","artists","posts"].entries()) {
    const id = String(index+1).repeat(8)+"-"+String(index+1).repeat(4)+"-"+String(index+1).repeat(4)+"-"+String(index+1).repeat(4)+"-"+String(index+1).repeat(12);
    rows[id] = {id,parent:{data_source_id:sources[kind]},last_edited_time:"2026-12-06T00:00:00Z",properties:{
      ...relation().properties,Name:{title:text("Page "+kind)},Slug:{rich_text:text("page-"+kind)},Status:{status:{name:"Published"}},
      "Publish Date":{date:{start:"2026-12-01"}},
      "Cover Image":{files:[{type:"external",external:{url:"https://media.example/legacy.webp"}}]},
    }};
  }
  const parents = Object.values(rows).filter(row=>row.id!==mediaID);
  let legacyDownloads = 0;
  t.mock.method(globalThis,"fetch",async (url,options) => {
    url=String(url);
    if(url===CATALOG_URL) return Response.json(publicCatalog(snapshotContent(await store.get(PUBLISHED_KEY))));
    if(url.includes("/blocks/")) return Response.json({results:[],has_more:false});
    if(url==="https://api.notion.com/v1/pages/"+mediaID) return Response.json(structuredClone(source));
    if(url==="https://media.example/central.webp") return new Response(bytes);
    if(url==="https://media.example/legacy.webp") {legacyDownloads++;return new Response(legacyBytes);}
    throw Error("Unexpected network request "+url);
  });
  const publish = createPublisher({authorize:()=>true,openStore:async()=>store,fetchPage:async id=>structuredClone(rows[id]),updatePage:()=>{throw Error("No real Notion writes");}});
  const request = id => new Request("https://fake.example/publish",{method:"POST",body:JSON.stringify({page_id:id})});
  // Draft staging rows and unpublished references cannot replace legacy covers.
  source.properties.Status.status.name="Draft";
  for(const row of parents) assert.equal((await publish(request(row.id))).status,200);
  assert.equal(legacyDownloads,3);
  source.properties.Status.status.name="Published";
  await publish(request(mediaID));
  const central = (await store.get(PUBLISHED_KEY)).records[mediaID].item.image;
  for(const row of parents) {
    // Same parent revision: dependency fingerprint must still detect the change.
    assert.equal((await (await publish(request(row.id))).json()).published,true);
    assert.equal((await store.get(PUBLISHED_KEY)).records[row.id].item.image,central);
  }
  assert.equal(legacyDownloads,3,"published cover reuse must avoid duplicate downloads");
  const content=snapshotContent(await store.get(PUBLISHED_KEY));
  assert.equal(content.gallery[0].galleryVisible,false);
  assert.equal(publicCatalog(content).content.gallery.length,0);
  for(const row of parents) {
    const kind=Object.keys(sources).find(kind=>sources[kind]===row.parent.data_source_id);
    const path=`/${kind}/page-${kind}/`;
    const response=await site(new Request("https://preview.example"+path),{deploy:{context:"branch-deploy"}});
    const html=await response.text(); assert.equal(response.status,200);
    assert.ok(html.includes(encodeURIComponent(central))); assert.doesNotMatch(html, /class="gallery-open"/);
    assert.doesNotMatch(renderPage(path,content,"test"), /class="gallery-open"/);
  }
  const archive=await site(new Request("https://preview.example/gallery/"),{deploy:{context:"branch-deploy"}});
  assert.doesNotMatch(await archive.text(), /Central cover|class="gallery-open"/);
  // A Media Draft transition reverts the parent cover on its next publish.
  source.properties.Status.status.name="Draft";
  await publish(request(parents[0].id));
  assert.notEqual((await store.get(PUBLISHED_KEY)).records[parents[0].id].item.image,central);
  // Native page covers and no-cover records remain valid fallback states.
  delete parents[0].properties["Cover Image"];
  parents[0].cover={type:"external",external:{url:"https://media.example/legacy.webp"}};
  assert.ok((await loadPage(parents[0],store,{blocks:[]})).image);
  delete parents[0].cover;
  assert.equal((await loadPage(parents[0],store,{blocks:[]})).image,undefined);
});

test("inline post body images remain independent of Cover Media", async t => {
  const bytes = await readFile("Resources/Placeholders/forest-dance-floor.webp");
  t.mock.method(globalThis,"fetch",async url=>{
    assert.equal(String(url),"https://media.example/inline.webp");
    return new Response(bytes);
  });
  const item = await loadPage({id:"post",parent:{data_source_id:sources.posts},properties:{
    Name:{title:[{plain_text:"Article"}]},Slug:{rich_text:[{plain_text:"article"}]},
  }},new MemoryStore(),{blocks:[{type:"image",image:{type:"external",external:{url:"https://media.example/inline.webp"},caption:[{plain_text:"Inline caption"}]}}]});
  assert.equal(item.image,undefined);
  assert.match(item.body, /<figure><img/);
  assert.match(item.body, /alt="Inline caption"/);
  assert.match(item.body, /<figcaption>Inline caption<\/figcaption>/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sources, loadPage } from "../notion.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { publicCatalog, CATALOG_URL } from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";
import site from "../netlify/functions/site.mjs";
import { MemoryStore } from "./helpers.mjs";

const mediaID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const relation = () => ({ properties: { "Cover Media": { relation: [{ id: mediaID }] } } });
const mediaPage = () => ({ id: mediaID, parent: { data_source_id: sources.gallery }, properties: { Status: { status: { name: "Published" } } } });
test("direct covers win even with legacy relations and published cover-only media", async t => {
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
    assert.equal((await (await publish(request(row.id))).json()).unchanged,true);
    assert.notEqual((await store.get(PUBLISHED_KEY)).records[row.id].item.image,central);
  }
  assert.equal(legacyDownloads,3);
  const content=snapshotContent(await store.get(PUBLISHED_KEY));
  assert.equal(content.gallery[0].galleryVisible,undefined);
  assert.equal(publicCatalog(content).content.gallery.length,1);
  for(const row of parents) {
    const kind=Object.keys(sources).find(kind=>sources[kind]===row.parent.data_source_id);
    const path=`/${kind}/page-${kind}/`;
    const response=await site(new Request("https://preview.example"+path),{deploy:{context:"branch-deploy"}});
    const html=await response.text(); assert.equal(response.status,200);
    assert.ok(html.includes(encodeURIComponent(content[kind][0].image)));
    for (const page of [html,renderPage(path,content,"test")])
      assert.equal(page.includes('class="gallery-open"'),kind==="events");
  }
  const archive=await site(new Request("https://preview.example/gallery/"),{deploy:{context:"branch-deploy"}});
  assert.match(await archive.text(), /Open Central cover/);
  // Unpublishing a Gallery record cannot change the direct cover.
  source.properties.Status.status.name="Draft";
  await publish(request(mediaID));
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

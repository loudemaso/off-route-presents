import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { homepagePhoto } from "../catalog-rules.mjs";
import { cardPath } from "../share-card.mjs";
import { publicCatalog, SITE_ORIGIN } from "../shared-catalog.mjs";
import { serveCard } from "../netlify/functions/share-image.mjs";

const content = { artists: [], events: [], posts: [], gallery: [] };
const photo = letter => ({ id: letter, image: "/content-images/" + letter.repeat(24) + ".png", homepageBanner: true });
const url = data => SITE_ORIGIN+cardPath(homepagePhoto(data).image);
test("Share cards follow the selected photo in both feeds",()=>{
 const data = { ...content, gallery: [{...photo("a"),video:"video"}, {...photo("b"),hideFromGallery:true}] };
 assert.equal(url(data), SITE_ORIGIN + "/share/home-v1-" + "b".repeat(24) + ".png.jpg");
 assert.equal(url(publicCatalog(data).content),url(data));
});
test("Default and uploaded photos produce full-size JPEGs with a centered white mark", async () => {
  const fallback = await serveCard(new Request(url(content)));
  assert.equal(fallback.status, 200);
  const input = await sharp({create:{width:600,height:900,channels:3,background:"#004000"}}).png().toBuffer();
  const target = url({...content,gallery:[photo("c")]});
  const reply = await serveCard(new Request(target), async () => input);
  assert.equal(reply.headers.get("content-type"), "image/jpeg");
  const bytes = Buffer.from(await reply.arrayBuffer());
  const {width,height,format} = await sharp(bytes).metadata();
  assert.deepEqual([width,height,format],[1200,630,"jpeg"]);
  const pixels = await sharp(bytes).removeAlpha().raw().toBuffer();
  assert.ok(pixels[1] > 30 && pixels[1] < 60);
  assert.ok(pixels.subarray(3*1200*260,3*1200*370).includes(255));
  const head = await serveCard(new Request(target,{method:"HEAD"}),async()=>input);
  assert.equal(head.headers.get("content-length"),String(bytes.length));
  assert.equal(head.body,null);
  assert.equal((await serveCard(new Request(target),async()=>null)).status,404);
  const bad = await serveCard(new Request(SITE_ORIGIN + "/share/home-v1-unknown.jpg"));
  assert.equal(bad.status,404);
  assert.equal(bad.headers.get("cache-control"),"no-store");
});

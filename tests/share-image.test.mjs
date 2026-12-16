import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { renderPage } from "../render.mjs";
import { publicCatalog, SITE_ORIGIN } from "../shared-catalog.mjs";
import { serveCard } from "../netlify/functions/share-image.mjs";

const content = { artists: [], events: [], posts: [], gallery: [] };
const photo = letter => ({ id: letter, image: "/content-images/" + letter.repeat(24) + ".png", homepageBanner: true });
const home = data => renderPage("/", data, "v");
const url = html => html.match(/property="og:image" content="([^"]+)"/)[1];

test("Homepage metadata matches the visible banner across production and preview", () => {
  const data = { ...content, gallery: [{...photo("a"),video:"video"}, {...photo("b"),hideFromGallery:true}] };
  const page = home(data);
  assert.ok(page.includes("b".repeat(24) + ".png"));
  assert.equal(url(page), SITE_ORIGIN + "/share/home-v1-" + "b".repeat(24) + ".png.jpg");
  assert.equal(url(home(publicCatalog(data).content)), url(page));
  assert.ok(page.includes('name="twitter:image" content="' + url(page) + '"'));
  assert.match(page, /og:image:width" content="1200"/);
  assert.match(page, /og:image:height" content="630"/);
  assert.notEqual(url(page), url(home({...content, gallery:[photo("c")]})));
  const event = { name:"Live", slug:"live", id:"x", lineup:[], image:"/flyer.jpg",body:"" };
  assert.equal(url(renderPage("/events/live/", {...content,events:[event]}, "v")), SITE_ORIGIN + "/flyer.jpg");
});

test("Default and uploaded photos produce full-size JPEGs with a centered white mark", async () => {
  const fallback = await serveCard(new Request(url(home(content))));
  assert.equal(fallback.status, 200);
  const input = await sharp({create:{width:600,height:900,channels:3,background:"#004000"}}).png().toBuffer();
  const target = url(home({...content,gallery:[photo("c")]}));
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

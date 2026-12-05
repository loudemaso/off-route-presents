import test from "node:test";
import assert from "node:assert/strict";
import { publicCatalog, fetchPublishedCatalog, CONTENT_ORIGIN, CATALOG_URL } from "../shared-catalog.mjs";
import { createPublishedCatalog } from "../netlify/functions/published-catalog.mjs";
import fixture from "./fixture.json" with { type: "json" };

const production = { deploy: { context: "production" } };
test("catalog exposes only public item fields and shared media URLs", () => {
  const content = structuredClone(fixture.content);
  const image = "/content-images/0123456789abcdef01234567.webp";
  Object.assign(content.posts[0], {
    image, internalSecret: "must-not-leak", fingerprint: "private", properties: {Status:"Draft"},
    body: '<a href="/events/test-event/">Event</a><img src="/.netlify/images?url=%2Fcontent-images%2Fx.webp" srcset="/.netlify/images?url=x 320w, /.netlify/images?url=x 640w">',
  });
  content.verification = { token: "private" };
  const catalog = publicCatalog(content);
  assert.equal(catalog.version, 1);
  assert.deepEqual(catalog.content.gallery, []);
  assert.equal(catalog.content.posts[0].image, CONTENT_ORIGIN + image);
  assert.match(catalog.content.posts[0].body, /href="\/events\/test-event\/"/);
  assert.equal((catalog.content.posts[0].body.match(/https:\/\/off-route-presents.netlify.app\/\.netlify\/images/g) || []).length, 3);
  assert.doesNotMatch(JSON.stringify(catalog), /must-not-leak|fingerprint|verification|properties/);
  assert.equal(content.posts[0].image, image);
});

test("catalog endpoint is production-only and read-only, including HEAD and errors", async () => {
  let reads = 0;
  const api = createPublishedCatalog({readContent:async () => { reads++; return fixture.content; }});
  const req = (method = "GET") => new Request(CATALOG_URL, {method});
  for (const name of ["branch-deploy", "deploy-preview", "dev", undefined])
    assert.equal((await api(req(), {deploy:{context:name}})).status, 404);
  for (const method of ["POST", "PUT", "DELETE", "PATCH"])
    assert.equal((await api(req(method), production)).status, 405);
  assert.equal(reads, 0);
  const response = await api(req(), production);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  assert.equal((await response.json()).content.events[0].name, "Test event");
  assert.equal(await (await api(req("HEAD"), production)).text(), "");
  const failure = createPublishedCatalog({readContent:() => { throw Error("private details"); }});
  const unavailable = await failure(req(), production);
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /private details/);
});

test("new publications and edits are visible on the next API read without redeploying", async () => {
  const content = structuredClone(fixture.content);
  const api = createPublishedCatalog({readContent:async () => content});
  const fetcher = async (url, options) => {
    assert.equal(url, CATALOG_URL);
    assert.equal(options.cache, "no-store");
    assert.deepEqual(options.headers, {Accept:"application/json"});
    return api(new Request(url), production);
  };
  assert.equal((await fetchPublishedCatalog(fetcher)).events.length, 1);
  content.events.push({...content.events[0], id:"new-event", slug:"new-event", name:"New publication"});
  content.events[0].name = "Edited publication";
  const next = await fetchPublishedCatalog(fetcher);
  assert.equal(next.events.length, 2);
  assert.equal(next.events[0].name, "Edited publication");
  content.events.shift();
  assert.equal((await fetchPublishedCatalog(fetcher)).events.length, 1);
});

test("catalog reader rejects upstream failure or incompatible data without a fixture fallback", async () => {
  await assert.rejects(fetchPublishedCatalog(async () => new Response("down", {status:503})), /HTTP 503/);
  await assert.rejects(fetchPublishedCatalog(async () => Response.json({version:2, content:{}})), /Unsupported/);
  await assert.rejects(fetchPublishedCatalog(async () => Response.json({version:1, content:{artists:[]}})), /Unsupported/);
});

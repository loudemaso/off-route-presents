import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { authenticated } from "../auth.mjs";
import { renderPage } from "../render.mjs";
import { createSite } from "../netlify/functions/site.mjs";
import { createPublisher } from "../netlify/functions/publish-content.mjs";
import { sources } from "../notion.mjs";
import { requiredFields } from "../validation.mjs";
import { PUBLISHED_KEY, snapshotContent } from "../published-content.mjs";
import { MemoryStore } from "./helpers.mjs";
import fixture from "./fixture.json" with { type: "json" };

const now = new Date("2026-11-19T15:00:00Z");
const page = (path, content = fixture.content, time = now) =>
  renderPage(path, content, "test", time);

test("authentication fails closed and accepts only the exact header", (t) => {
  process.env.PUBLISH_SECRET = "test-secret";
  t.after(() => delete process.env.PUBLISH_SECRET);
  const req = (value) =>
    new Request("https://example.com", {
      headers: value ? { "x-publish-secret": value } : {},
    });
  assert.equal(authenticated(req()), false);
  assert.equal(authenticated(req("bad")), false);
  assert.equal(authenticated(req("test-secret")), true);
  delete process.env.PUBLISH_SECRET;
  assert.equal(authenticated(req("test-secret")), false);
});

test("detail, listing, and related pages reflect the same content", () => {
  const content = structuredClone(fixture.content);
  content.events[0].name = "UPDATED EVENT";
  content.events[0].slug = "updated";
  assert.match(page("/events/", content), /UPDATED EVENT/);
  assert.match(page("/events/updated/", content), /UPDATED EVENT/);
  assert.match(page("/artists/test-artist/", content), /UPDATED EVENT/);
  assert.equal(page("/events/test-event/", content), null);
  content.events = [];
  assert.equal(page("/events/updated/", content), null);
  assert.doesNotMatch(page("/artists/test-artist/", content), /UPDATED EVENT/);
});

test("post labels are consistent across listings and related content", () => {
  assert.match(page("/").replace(/<[^>]*>/g, ""), /See what.s new/);
  assert.match(page("/posts/").replace(/<[^>]*>/g, ""), /See what.s new/);
  assert.match(page("/events/test-event/"), /<h2>Related posts<\/h2>/);
  const artist = page("/artists/test-artist/");
  assert.match(artist, /<h2>Related events<\/h2>/);
  assert.match(artist, /<h2>Related posts<\/h2>/);
  const post = page("/posts/test-post/");
  assert.match(post, /<h2>Related events<\/h2>/);
  assert.match(post, /<h2>Related artists<\/h2>/);
  assert.doesNotMatch(post, /Field notes|On the bill/);
  const categorized = structuredClone(fixture.content);
  categorized.posts[0].category = "Field notes";
  assert.doesNotMatch(page("/", categorized), /Field notes/i);
  assert.doesNotMatch(page("/posts/", categorized), /Field notes/i);
  assert.doesNotMatch(page("/posts/test-post/", categorized), /Field notes/i);
});

test("empty collections and Denver event grouping need no rebuild", () => {
  const empty = { artists: [], events: [], posts: [] };
  assert.match(page("/", empty), /New dates coming soon/);
  const html = page("/events/", fixture.content, new Date("2030-01-01"));
  assert.match(html, /Past shows/);
  assert.match(html, /New dates coming soon/);
  const content = structuredClone(fixture.content);
  page("/", content);
  assert.deepEqual(content, fixture.content);
});

test("Contact and invalid routes never load or traverse CMS content", async () => {
  const site = createSite({
    readContent: () => {
      throw Error("Should not read content");
    },
  });
  assert.equal(
    (await site(new Request("https://example.com/contact/"))).status,
    200,
  );
  assert.equal(
    (await site(new Request("https://example.com/events/not/a/route/"))).status,
    404,
  );
  assert.ok(
    renderPage(
      "/contact/",
      new Proxy(
        {},
        {
          get() {
            throw Error("Should not traverse content");
          },
        },
      ),
      "test",
    ),
  );
});

test("artist listing does not render unrelated events or posts", () => {
  const content = {
    artists: fixture.content.artists,
    events: [
      {
        get start() {
          throw Error("Unrelated event rendered");
        },
      },
    ],
    posts: [{}],
  };
  assert.match(page("/artists/", content), /Test artist/);
});

test("page handler uses one content read, disables HTML caching, and supports HEAD", async () => {
  let reads = 0;
  const site = createSite({
    readContent: async () => {
      reads++;
      return fixture.content;
    },
  });
  const response = await site(new Request("https://example.com/events"));
  assert.equal(response.status, 200);
  assert.equal(reads, 1);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const head = await site(
    new Request("https://example.com/events/", { method: "HEAD" }),
  );
  assert.equal(await head.text(), "");
  assert.equal(head.status, 200);
  const missing = await site(
    new Request("https://example.com/events/missing/"),
  );
  assert.equal(missing.status, 404);
});

test("responsive images retain eager hero loading and defer below-fold cards", () => {
  const html = page("/");
  assert.match(html, /class="crowd"[^>]*loading="eager"/);
  assert.match(html, /class="show-tile"[\s\S]*?loading="lazy"/);
  assert.match(html, /srcset="[^\"]+320w, [^\"]+640w, [^\"]+960w"/);
  assert.match(html, /\.netlify\/images\?url=/);
});

test("only Name is required; missing optional fields are accepted", () => {
  const incomplete = {
    properties: {
      Name: { title: [{ plain_text: "Test" }] },
      Slug: { rich_text: [{ plain_text: "test" }] },
    },
  };
  assert.deepEqual(requiredFields(incomplete, "events"), []);
  incomplete.properties.Name.title = [];
  assert.deepEqual(requiredFields(incomplete, "events"), ["Name is required"]);
});

test("actual publisher loads Notion content, persists images, updates, rejects invalid data, and unpublishes", async (t) => {
  process.env.PUBLISH_SECRET = "test-secret";
  t.after(() => delete process.env.PUBLISH_SECRET);
  process.env.NOTION_TOKEN = "test-only";
  t.after(() => delete process.env.NOTION_TOKEN);
  const id = "11111111-1111-1111-1111-111111111111";
  const store = new MemoryStore();
  await store.setJSON(PUBLISHED_KEY, { version: 1, records: {} });
  const text = (value) => [{ plain_text: value }];
  let current = {
    id,
    parent: { data_source_id: sources.events },
    last_edited_time: "2026-11-19T18:00:00.000Z",
    properties: {
      Name: { title: text("Live event") },
      Slug: { rich_text: text("live-event") },
      Status: { status: { name: "Published" } },
      "Show Starts": { date: { start: "2026-12-01T20:00:00-07:00" } },
      "Cover Image": {
        files: [
          {
            type: "external",
            external: { url: "https://images.example/poster.webp" },
          },
        ],
      },
    },
  };
  const bytes = await readFile(
    "Resources/Placeholders/forest-dance-floor.webp",
  );
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/blocks/"))
      return Response.json({
        results: [
          { type: "paragraph", paragraph: { rich_text: text("The story") } },
        ],
        has_more: false,
      });
    if (String(url).startsWith("https://images.example/"))
      return new Response(bytes);
    throw Error("Unexpected request: " + url);
  });
  const publish = createPublisher({
    fetchPage: async () => structuredClone(current),
    openStore: async () => store,
  });
  const req = () =>
    new Request("https://example.com/publish", {
      method: "POST",
      headers: { "x-publish-secret": "test-secret" },
      body: JSON.stringify({ data: { id } }),
    });
  let response = await publish(req());
  assert.equal((await response.json()).published, true);
  let item = snapshotContent(await store.get(PUBLISHED_KEY)).events[0];
  assert.equal(item.name, "Live event");
  assert.match(item.image, /^\/content-images\//);
  assert.ok(item.imageWidth > 0);
  assert.match(item.body, /The story/);
  assert.ok(await store.get("media/" + item.image.split("/").pop()));
  current.last_edited_time = "2026-11-19T18:01:00.000Z";
  current.properties.Name.title = text("Updated event");
  await publish(req());
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events[0].name,
    "Updated event",
  );
  current.last_edited_time = "2026-11-19T18:02:00.000Z";
  current.properties.Name.title = [];
  response = await publish(req());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).published, false);
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events[0].name,
    "Updated event",
  );
  assert.ok(await store.get("publishing-errors/" + id));
  current.properties.Status.status.name = "Draft";
  current.last_edited_time = "2026-11-19T18:03:00.000Z";
  await publish(req());
  assert.equal(
    snapshotContent(await store.get(PUBLISHED_KEY)).events.length,
    0,
  );
  assert.equal(await store.get("publishing-errors/" + id), null);
});

test("publisher refuses unauthorized and unrelated pages before storage access", async () => {
  const publish = createPublisher({
    fetchPage: () => {
      throw Error("Should not fetch");
    },
  });
  assert.equal(
    (await publish(new Request("https://example.com/publish"))).status,
    401,
  );
});

test("related events stay chronological and posts newest first regardless of storage order", () => {
  const content = structuredClone(fixture.content);
  const event = content.events[0];
  content.events = [
    {
      ...event,
      id: "later",
      slug: "later-event",
      name: "LATER EVENT",
      start: "2027-02-06",
    },
    { ...event, name: "EARLIER EVENT", start: "2026-12-05" },
  ];
  const post = content.posts[0];
  content.posts = [
    { ...post, name: "OLDER POST", date: "2026-10-01" },
    {
      ...post,
      id: "newer",
      slug: "newer-post",
      name: "NEWER POST",
      date: "2026-11-01",
    },
  ];
  const original = structuredClone(content);
  const html = page("/artists/test-artist/", content);
  assert.ok(html.includes("EARLIER EVENT") && html.includes("LATER EVENT"));
  assert.ok(html.indexOf("EARLIER EVENT") < html.indexOf("LATER EVENT"));
  assert.ok(html.includes("NEWER POST") && html.includes("OLDER POST"));
  assert.ok(html.indexOf("NEWER POST") < html.indexOf("OLDER POST"));
  assert.deepEqual(content, original);
});

test('webhooks verify raw-body signatures and reject changed payloads', async () => {
  const {createWebhook} = await import('../netlify/functions/notion-events.mjs');
  const {createHmac} = await import('node:crypto');
  const store = new MemoryStore(); let calls = 0;
  const hook = createWebhook({openStore:async()=>store, setupSecret:()=> 'setup', publish:async req=>{ calls++; assert.equal((await req.json()).page_id,'abc'); return Response.json({applied:true}); }});
  const req = (body,signature) => new Request('https://example.com/notion-events/setup',{method:'POST',body,headers:signature?{'x-notion-signature':signature}:{}});
  await hook(req(JSON.stringify({verification_token:'token'})));
  const raw = JSON.stringify({type:'page.content_updated',entity:{id:'abc'}});
  const sig = 'sha256='+createHmac('sha256','token').update(raw).digest('hex');
  assert.equal((await hook(req(raw))).status,401);
  assert.equal((await hook(req(raw+' ',sig))).status,401);
  assert.equal((await hook(req(raw,sig))).status,200);
  assert.equal(calls,1);
  assert.equal((await hook(new Request('https://example.com/notion-events/setup',{headers:{'x-setup-secret':'setup'}}))).status,403);
});

test('production rendering removes example overrides and allows indexing', () => {
  const content = structuredClone(fixture.content); content.events[0].sample = true;
  content.events[0].ticketStatus = 'Coming soon'; content.events[0].ticket = '';
  const html = page('/events/test-event/',content);
  assert.doesNotMatch(html,/Example event|Example ·|name="robots" content="noindex"/);
  assert.match(html,/Coming soon/);
});

test('duplicate events skip loading media and body edits update without a status change', async t => {
  process.env.PUBLISH_SECRET = 'test-secret'; t.after(()=>delete process.env.PUBLISH_SECRET);
  const id = '22222222-2222-2222-2222-222222222222';
  const store = new MemoryStore(); await store.setJSON(PUBLISHED_KEY,{version:1,records:{}});
  let fingerprint = 'first', loads = 0;
  const current = {id,parent:{data_source_id:sources.events},last_edited_time:'2026-12-03T01:00:00Z',properties:{Name:{title:[{plain_text:'Event'}]},Slug:{rich_text:[{plain_text:'event'}]},Status:{status:{name:'Published'}}}};
  const publish = createPublisher({fetchPage:async()=>structuredClone(current),openStore:async()=>store,prepare:async()=>({fingerprint}),load:async()=>{loads++;return {id,slug:'event',body:fingerprint};}});
  const req=()=>new Request('https://example.com/publish',{method:'POST',headers:{'x-publish-secret':'test-secret'},body:JSON.stringify({page_id:id})});
  await publish(req()); await publish(req()); assert.equal(loads,1);
  fingerprint='edited body'; current.last_edited_time='2026-12-03T01:01:00Z'; await publish(req());
  assert.equal(loads,2); assert.equal((await store.get(PUBLISHED_KEY)).records[id].item.body,'edited body');
});

test('post related events and artists render linked image cards, with optional-cover fallback', () => {
  const html = page('/posts/test-post/');
  const events = html.split('<h2>Related events</h2>')[1].split('</section>')[0];
  const artists = html.split('<h2>Related artists</h2>')[1].split('</section>')[0];
  assert.match(events, /class="show-grid"/);
  assert.match(events, /href="\/events\/test-event\/"[^>]*><img/);
  assert.match(events, /alt="Poster"/);
  assert.match(artists, /class="people-grid"/);
  assert.match(artists, /href="\/artists\/test-artist\/"[^>]*><img/);
  assert.match(artists, /alt="Test portrait"/);
  const noImages = structuredClone(fixture.content);
  delete noImages.events[0].image; delete noImages.artists[0].image;
  const fallback = page('/posts/test-post/', noImages);
  assert.match(fallback, /class="show-tile no-cover"/);
  assert.match(fallback, /class="person no-cover"/);
});

test("homepage keeps a static banner and event cards outside it", async () => {
  const html = page("/");
  const hero = html.split('<section class="hero">')[1].split('</section>')[0];
  assert.match(hero, /class="crowd"/);
  assert.ok(hero.includes("Take the<br><em>long way.</em>"));
  assert.match(hero, /Explore events/);
  assert.doesNotMatch(hero, /pinned|test-event/);
  const shows = html.split('<section class="paper shows">')[1].split('</section>')[0];
  assert.match(shows, /<p class="kicker">Events<\/p>/);
  assert.match(shows.replace(/<[^>]*>/g, ""), /See you there/);
  assert.ok(shows.includes('href="/events/test-event/"'));
  const css = await readFile("styles.css", "utf8");
  const bannerRules = [...css.matchAll(/\.crowd\s*\{([^}]*)\}/g)].map(match => match[1]);
  assert.equal(bannerRules.length, 2);
  for (const rule of bannerRules) assert.doesNotMatch(rule, /animation|transition|transform|filter|mix-blend-mode/);
  assert.doesNotMatch(hero, /stage-inks|feColorMatrix/);
  const washes = [...css.matchAll(/\.wash\s*\{([^}]*background:[^}]*)\}/g)];
  assert.equal(washes.length, 2);
  for (const [, rule] of washes) {
    assert.match(rule, /linear-gradient\(.*rgb\(0 0 0 \/ /);
    assert.doesNotMatch(rule, /var\(--grain\)|#0c1c16/);
  }
  assert.doesNotMatch(css, /@keyframes ambient|\.pinned/);
});

test("page headers including Contact omit decorative contours", () => {
  for (const path of ["/", "/contact/", "/gallery/", "/events/", "/artists/", "/posts/", "/events/test-event/", "/artists/test-artist/", "/posts/test-post/"]) {
    const html = page(path);
    assert.ok(html, path);
    assert.doesNotMatch(html, /class="contours"/, path);
    assert.match(html, /<h1>/, path);
  }
  const hero = page("/").split('<section class="hero">')[1].split('</section>')[0];
  assert.match(hero, /forest-dance-floor/);
  assert.match(hero, /class="crowd"/);
  assert.match(hero, /class="wash"/);
  assert.match(hero, /class="wrap hero-inner"/);
  assert.match(page("/contact/").replace(/<[^>]*>/g, ""), /Get in touch/);
  assert.match(page("/contact/"), /href="mailto:brie@offroutepresents.com"/);
});


test("top-level headers use page names and specific headlines without generic introductions", () => {
  const headings = {events:"See you there", artists:"Meet our artists", posts:"See what’s new", gallery:"Relive the moment", contact:"Get in touch"};
  for (const [route, headline] of Object.entries(headings)) {
    const html = page("/" + route + "/");
    const intro = html.match(/<section class="intro">([\s\S]*?)<\/section>/)[1];
    const label = route[0].toUpperCase() + route.slice(1);
    assert.ok(intro.replace(/<[^>]*>/g, '').includes(label + headline));
    assert.equal((intro.match(/<p/g) || []).length, route === "contact" ? 2 : 1);
    assert.ok(html.includes('<title>' + (route === "contact" ? "About and contact" : label) + ' | Off Route Presents</title>'));
  }
  for (const kind of ["events", "artists", "posts"]) {
    const item = fixture.content[kind][0];
    assert.ok(page('/' + kind + '/' + item.slug + '/').includes('<h1>' + item.name + '</h1>'));
  }
});

test("Contact is one green intro with one public email and an unchanged shared footer", () => {
  const html = page("/contact/");
  const main = html.match(/<main id="main">([\s\S]*?)<\/main>/)[1];
  assert.equal((main.match(/<section/g) || []).length, 1);
  assert.match(main, /Questions or ideas\? Email Brie at <a class="contact-email" href="mailto:brie@offroutepresents.com">brie@offroutepresents.com<\/a>\./);
  assert.equal((main.match(/mailto:/g) || []).length, 1);
  assert.doesNotMatch(main, /paper|inquiries|Artist booking|Events and partnerships|General inquiry|Contact Brie/);
  assert.equal(html.split('<footer>')[1], page('/artists/').split('<footer>')[1].replace('href="/artists/" aria-current="page"','href="/artists/" ').replace('href="/contact/" ','href="/contact/" aria-current="page"'));
});


test("homepage content sections match index copy while retaining their cards and links", () => {
 const html = page("/");
 for (const [label, headline, card] of [["Events", "See you there", "show-grid"], ["Artists", "Meet our artists", "people-grid"], ["Posts", "See what’s new", "story-card"]]) {
   const section = html.split('<p class="kicker">' + label + '</p>')[1].split('</section>')[0];
   assert.ok(section.replace(/<[^>]*>/g, '').includes(headline));
   assert.ok(section.includes('href="/' + label.toLowerCase() + '/"'));
   assert.ok(section.includes(card));
 }
});

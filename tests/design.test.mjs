import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createSite } from "../netlify/functions/site.mjs";
import { renderPage, sitemap, newsletterReceipt } from "../render.mjs";
import { CATALOG_URL, SITE_ORIGIN } from "../shared-catalog.mjs";
import fixture from "./fixture.json" with { type: "json" };

const render = (path, content = fixture.content, now = "2026-11-15") =>
  renderPage(path, content, "test", new Date(now));

test("tickets respect the Denver show date, status, and a real destination", () => {
  const content = structuredClone(fixture.content);
  const show = content.events[0];
  assert.doesNotMatch(render("/", content), /Get tickets/);
  show.ticket = "https://example.org/tickets";
  for (const path of ["/", "/events/", "/events/test-event/"]) {
    assert.match(
      render(path, content, "2026-12-06T04:00:00Z"),
      /href="https:\/\/example.org\/tickets">Get tickets/,
    );
    assert.doesNotMatch(
      render(path, content, "2026-12-06T08:00:00Z"),
      /Get tickets/,
    );
  }
  for (const status of ["Sold out", "Coming soon", "Cancelled", "Free"]) {
    show.ticketStatus = status;
    assert.doesNotMatch(render("/events/", content), /Get tickets/);
    assert.ok(render("/", content).includes(status));
  }
  assert.match(render("/events/test-event/", content), /Event information/);
});

test("lists follow the page heading, missing image descriptions fall back to the item name", () => {
  const content = structuredClone(fixture.content);
  for (const kind of ["posts", "artists", "events"]) {
    const item = content[kind][0];
    item.alt = "";
    const html = render("/" + kind + "/", content);
    assert.ok(html.includes('alt="' + item.name + '"'));
    assert.match(html, /<h2><a href=/);
    assert.doesNotMatch(html, /gallery\.js/);
  }
  const empty = render("/", { artists: [], events: [], posts: [] });
  assert.doesNotMatch(empty, /<h2>(Artists|Posts)<\/h2>/);
});

test("homepage sections and index headings use the navigation labels", () => {
  const home = render("/");
  for (const label of ["Events", "Artists", "Posts", "Gallery"]) {
    if (label !== "Gallery") assert.ok(home.includes(`<h2>${label}</h2>`));
    assert.ok(render("/" + label.toLowerCase() + "/").includes(`<h1>${label}</h1>`));
  }
  assert.match(home, /<footer>.*Independent artist management, booking &amp; live events in Denver, Colorado\./);
});

test("canonical URLs match public sitemap entries and never include account pages or the host header", async () => {
  assert.equal(CATALOG_URL, "https://off-route-presents.netlify.app/api/published-content");
  const xml = sitemap(fixture.content);
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(urls.length, 9);
  for (const url of urls) {
    assert.ok(url.startsWith(SITE_ORIGIN + "/"));
    const html = render(new URL(url).pathname);
    assert.ok(html.includes('rel="canonical" href="' + url + '"'));
    assert.ok(html.includes('property="og:url" content="' + url + '"'));
    assert.ok(html.includes('property="og:image" content="' + SITE_ORIGIN + '/'));
    assert.doesNotMatch(html, /content="undefined"/);
  }
  assert.doesNotMatch(xml, /sign-in|media-upload|reset-password/);
  const site = createSite({ readContent: async () => fixture.content });
  const response = await site(
    new Request("https://branch.example/sitemap.xml"),
  );
  assert.match(response.headers.get("content-type"), /application\/xml/);
  assert.equal(await response.text(), xml);
});

test("missing and unavailable pages retain status codes, navigation, and empty HEAD responses", async (t) => {
  t.mock.method(console, "error", () => {});
  const site = createSite({ readContent: async () => fixture.content });
  const outage = createSite({
    readContent: async () => {
      throw Error("offline");
    },
  });
  for (const [handler, path, status] of [
    [site, "/events/no-show/", 404],
    [site, "/invalid/", 404],
    [outage, "/", 503],
  ]) {
    for (const method of ["GET", "HEAD"]) {
      const res = await handler(
        new Request("https://example.org" + path, { method }),
      );
      assert.equal(res.status, status);
      const html = await res.text();
      if (method === "HEAD") assert.equal(html, "");
      else {
        assert.match(html, /content="noindex"/);
        assert.match(html, /class="button"/);
      }
    }
  }
  assert.match(await readFile("dist/404.html", "utf8"), /Page not found/);
});

test("navigation stays in the header and the footer contains only branding", () => {
  for (const path of ["/", "/events/", "/artists/", "/posts/", "/gallery/", "/contact/"]) {
    const html = render(path);
    assert.match(html, /<nav class="ticket-nav" aria-label="Main">/);
    const footer = html.split("<footer>")[1].split("</footer>")[0];
    assert.doesNotMatch(footer, /<(nav|a|button)\b/);
    assert.match(footer, /alt="Off Route Presents"/);
    assert.match(footer, /Independent artist management, booking &amp; live events in Denver, Colorado\./);
  }
});

test("newsletter signup and static Netlify registration agree", async () => {
  const home = render("/");
  assert.ok(home.includes('id="newsletter-title"'));
  assert.match(home, /data-newsletter-signup/);
  assert.match(home, /role="status"/);
  assert.match(home, /src="\/newsletter\.js" defer/);
  assert.doesNotMatch(newsletterReceipt("test"), /src="\/newsletter\.js"/);
  assert.ok(home.indexOf('<h2>Events</h2>') < home.indexOf('id="newsletter-title"'));
  for (const html of [home, newsletterReceipt("test")]) {
    assert.match(html, /name="off-route-updates" method="POST" action="\/newsletter-received\.html"/);
    assert.match(html, /name="email" type="email" autocomplete="email" required/);
    assert.match(html, /name="bot-field"/);
  }
  const html = await readFile("dist/newsletter-received.html", "utf8");
  assert.match(html, /data-netlify="true" netlify-honeypot="bot-field" hidden/);
  assert.doesNotMatch(render("/contact/"), /class="contact-email"[^>]+>[^<]+<\/a>\./);
});

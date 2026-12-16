import test from "node:test";
import assert from "node:assert/strict";
import { renderPage, sitemap } from "../render.mjs";

const empty = { artists: [], events: [], gallery: [], posts: [] };
const gig = {
  id: "night", name: "Winter Night", slug: "night", venue: "Blue Hall",
  start: "2026-12-18T05:00:00Z", image: "/poster.jpg", lineup: ["a"],
  ticket: "https://tickets.example/show", ticketStatus: "On sale", body: "Original notes",
};
const catalog = {
  events: [gig, { ...gig, name: "Early", id: "early", slug: "early", start: "2026-10-01", ticket: "" },
    { ...gig, name: "Undated", id: "tba", slug: "tba", start: "", ticket: "" }],
  artists: [{ id: "a", slug: "artist", name: "Opening Artist" }],
  posts: [{ id: "p", artists: [], events: ["night"], slug: "recap", name: "Night recap", date: "2026-12-19" }],
  gallery: [{ id: "g", events: ["night"], image: "/photo.jpg", name: "Live photo" }],
};
const after = new Date("2026-12-18T07:00:00Z");

test("Events change sections at Denver midnight without a content update", () => {
  const before = renderPage("/events/", catalog, "v", new Date(+after - 1));
  assert.match(before, /Upcoming Events.*Winter Night.*Undated.*Past Events.*Early/s);
  assert.ok(before.includes(gig.ticket));
  const html = renderPage("/events/", catalog, "v", after);
  assert.match(html, /Upcoming Events.*Undated.*Past Events.*Winter Night.*Early/s);
  assert.equal(html.match(/Winter Night<\/a>/g).length, 1);
  assert.ok(!html.includes(gig.ticket));
  assert.ok(!renderPage("/", catalog, "v", after).includes("Winter Night"));
  assert.match(renderPage("/events/", empty, "v"), /Upcoming Events.*Past Events.*After each show/s);
});

test("Published past show URLs retain artwork, date, venue, lineup, recaps and photos", () => {
  const html = renderPage("/events/night/", catalog, "v", after);
  for (const text of ["poster.jpg", "Blue Hall", gig.start.replace("Z", ".000Z"), "Opening Artist",
    "Original notes", "/posts/recap/", "photo.jpg", "Live photo"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes(gig.ticket));
  assert.ok(!html.includes("On sale"));
  assert.ok(sitemap(catalog).includes("/events/night/"));
});

test("Homepage, social links and merch work without published records", () => {
  const home = renderPage("/", empty, "v");
  assert.match(home, /hero-logo.*Follow the music.*I'm Brie.*The Off Route Collective.*Megan Hamilton.*Lou DeMaso.*Jacob Butler/s);
  for (const page of [home, renderPage("/contact/", null, "v"), renderPage("/merch", null, "v")]) {
    assert.match(page.split("</header>")[0], /instagram.com\/offroutepresents\//);
    assert.match(page, /mailto:brie@offroutepresents.com/);
    assert.match(page, /href="\/merch\/"/);
  }
  assert.match(renderPage("/merch/", null, "v"), /merch coming soon/i);
  assert.ok(sitemap(empty).includes("/merch/"));
});

test("Shared navigation, footer and section headers stay consistent", () => {
  for (const path of ["/", "/artists/", "/events/", "/posts/", "/gallery/", "/merch/", "/contact/"]) {
    const page = renderPage(path, empty, "v");
    const header = page.split("</header>")[0].split("<header")[1];
    assert.doesNotMatch(header, /<img/);
    assert.match(header, /instagram.com\/offroutepresents\/.*?<a href="\/"[^>]*>Home<\/a>.*?>Events<\/a>/s);
    assert.equal(header.match(/aria-current="page"/g)?.length, 1);
    assert.ok(header.includes('href="' + path + '" aria-current="page"'));
    assert.match(page, /<footer>.*Contact Off Route.*mailto:brie@offroutepresents.com.*Follow Off Route.*@offroutepresents/s);
    assert.doesNotMatch(page, /contact-band|Jump to past events/);
  }
  const main = path => renderPage(path, empty, "v").split('<main id="main">')[1].split("</main>")[0];
  assert.equal(main("/merch/").split("</section>")[0], main("/artists/").split("</section>")[0].replace("Artists", "Merch"));
  assert.equal(main("/merch/"), main("/gallery/").replace("Gallery", "Merch").replace("Photos", "Off Route and artist merch"));
});

test("External destinations open separately across templates and published Notion content", () => {
  const before = new Date("2026-12-17T12:00:00Z");
  const artist = {
    ...catalog.artists[0],
    links: [["Listen", "https://music.example/artist"]],
    body: '<a href="https://press.example/post?a=1&amp;b=2">Review</a>' +
      '<a href="https://offroutepresents.com/events/">Events</a>' +
      '<a href="https://www.offroutepresents.com/gallery/">Gallery</a>' +
      '<a href="//offroutepresents.com.example.org/">External</a>',
  };
  const data = { ...catalog, artists: [artist] };
  const pages = ["/", "/events/", "/events/night/", "/artists/artist/", "/contact/"]
    .map(path => renderPage(path, data, "v", before)).join("");
  const tags = [...pages.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>/g)];
  for (const url of [gig.ticket, "https://music.example/artist", "https://press.example/post?a=1&amp;b=2",
    "https://www.instagram.com/offroutepresents/", "https://louisdemaso.com/home/", "//offroutepresents.com.example.org/"]) {
    assert.ok(tags.some(([, href]) => href === url), url);
  }
  for (const [tag, href] of tags) {
    if (/^(https?:)?\/\//.test(href) && !/^https:\/\/(www\.)?offroutepresents\.com\//.test(href)) {
      assert.match(tag, /target="_blank" rel="noopener"/);
    } else {
      assert.doesNotMatch(tag, /target=/);
    }
  }
});

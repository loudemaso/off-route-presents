import test from "node:test";
import assert from "node:assert/strict";
import { loadPage, sources } from "../notion.mjs";
import { publicCatalog } from "../shared-catalog.mjs";
import { renderPage } from "../render.mjs";

async function artist(name, order) {
  const slug = name.toLowerCase().replaceAll(" ", "-");
  return loadPage({
    id: slug, parent: { data_source_id: sources.artists },
    properties: {
      Name: { title: [{ plain_text: name }] },
      Slug: { rich_text: [{ plain_text: slug }] },
      "Display Order": { number: order },
    },
  }, null, { blocks: [] });
}

function roster(path, artists) {
  const { content } = publicCatalog({ artists });
  const html = renderPage(path, content, "test");
  return Array.from(html.matchAll(/<article class="person[^"]*">[\s\S]*?<a href="\/artists\/([^/]+)\//g), m => m[1]);
}

test("Notion rank controls both public lists, with zero first, ties alphabetical and blanks last", async () => {
  const artists = await Promise.all([
    artist("Manic Focus", null), artist("Zulu", 20), artist("Yarrow", 20),
    artist("Zero", 0), artist("Able", null), artist("X", 5),
  ]);
  const expected = ["zero", "x", "yarrow", "zulu", "able", "manic-focus"];
  assert.deepEqual(roster("/artists/", artists), expected);
  assert.deepEqual(roster("/", artists), expected.slice(0, 3));
  artists[0] = await artist("Manic Focus", 2);
  assert.deepEqual(roster("/", artists), ["zero", "manic-focus", "x"]);
});

test("legacy entries use migration priorities only until synced", async () => {
  const a = await artist("Manic Focus", null);
  const b = await artist("BUTTONZ", 30);
  delete a.order;
  assert.deepEqual(roster("/", [b, a]), ["manic-focus", "buttonz"]);
  a.order = null;
  assert.deepEqual(roster("/", [b, a]), ["buttonz", "manic-focus"]);
});

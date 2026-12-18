import test from "node:test";
import assert from "node:assert/strict";
import { publishedReader } from "../app/content/catalog-cache.ts";
import {
  mkdtemp,
  cp,
  readFile,
  writeFile,
  readdir,
  rm,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("registrations survive copy edits and reject accidental remaps", async () => {
  const folder = await mkdtemp(join(tmpdir(), "registry-"));
  try {
    const path = "app/fields.ts",
      migrations = "netlify/database/migrations";
    for (const f of [
      path,
      "app/widget-copy.ts",
      "scripts/register-components.mjs",
      migrations,
    ])
      await cp(f, join(folder, f), { recursive: true });
    const original = await readFile(path, "utf8");
    const entries = await readdir(join(folder, migrations));
    const check = () =>
      execFileSync(
        process.execPath,
        ["scripts/register-components.mjs", "--check"],
        { cwd: folder, stdio: "pipe" },
      );
    const changed = original.replace(
      /(defineComponent\("Hero", "homepage.hero",[\s\S]*?title\(")[^"]+"/,
      '$1Different seed"',
    );
    assert.notEqual(changed, original);
    await writeFile(join(folder, path), changed);
    check();
    assert.deepEqual(await readdir(join(folder, migrations)), entries);
    await writeFile(
      join(folder, path),
      original.replace('"Hero", "homepage.hero"', '"Renamed", "homepage.hero"'),
    );
    assert.throws(check, /component_type|Component type changed/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
test("one fetch per refresh, scoped relations, banner and withdrawal without stale reads", async () => {
  const c = {
    artists: ["a", "b", "c", "d", "e"].map((id, order) => ({
      id,
      slug: id,
      name: id,
      order,
    })),
    events: [{ id: "show", slug: "show", start: "2030-01-01", lineup: ["d"] }],
    posts: [{ id: "story", slug: "story", events: ["show"], artists: ["a"] }],
    gallery: [
      {
        id: "banner",
        homepageBanner: true,
        image: "/example.jpg",
        hideFromGallery: true,
        artists: ["a"],
      },
      { id: "media", events: ["show"], artists: ["b"] },
    ],
  };
  let now = Date.parse("2030-01-01T12:00:00Z"),
    calls = 0,
    fail = false;
  const query = publishedReader(
    async () => {
      calls++;
      if (fail) throw Error("offline");
      return structuredClone(c);
    },
    () => now,
  );
  const [home, artist, show, listing] = await Promise.all([
    query("home"),
    query("artists", "a"),
    query("events", "show"),
    query("artists"),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(
    home.artists.map((a) => a.id),
    ["a", "b", "c", "d"],
  );
  assert.equal(home.gallery[0].id, "banner");
  assert.equal(artist.gallery[0].id, "banner");
  assert.deepEqual(
    show.artists.map((a) => a.id),
    ["b", "d"],
  );
  assert.equal(show.posts[0].id, "story");
  assert.equal((await query("gallery")).gallery.length, 1);
  assert.equal((await query("posts", "story")).events[0].id, "show");
  assert.deepEqual(listing.posts, []);
  c.posts = [];
  now += 31000;
  assert.deepEqual((await query("events", "show")).posts, []);
  assert.equal(await query("artists"), listing);
  assert.equal(calls, 2);
  now += 86400000;
  assert.deepEqual((await query("home")).events, []);
  now += 31000;
  fail = true;
  assert.equal(await query("artists"), listing);
  now += 121000;
  await assert.rejects(query("artists"), /offline/);
  fail = false;
  c.artists = [];
  assert.deepEqual((await query("artists", "a")).artists, []);
});

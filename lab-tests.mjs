// Run with a local Next server on port 3000. No test traffic goes to the hosted write API.
import test from "node:test";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:" + Number(process.env.LAB_PORT || 3000);
async function call(body, status = 200) {
  const r = await fetch(origin + "/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(
    r.status,
    status,
    await r
      .clone()
      .text()
      .then((s) => (r.status === status ? "" : s.slice(0, 140))),
  );
  return r.json();
}
test("homepage has published sections, no live forms or publisher", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /About Off Route/);
  assert.match(html, /class="show-grid"/);
  assert.doesNotMatch(html, /<form\b|action="\/publish|data-newsletter-signup/);
});
test("workspace isolation, role enforcement, stale reset protection and reset", async () => {
  const r = await call({ action: "create" });
  const admin = { id: r.id, token: r.token };
  const editor = { id: r.id, token: r.editor };
  const save = {
    action: "save",
    key: "homepage.about.body",
    value: "<p>hello there</p>",
    revision: 0,
  };
  await call(save, 401);
  await call({ ...editor, action: "reset" }, 403);
  await call(
    { ...editor, action: "lock", key: "homepage.about.title", locked: true },
    403,
  );
  await call({ ...editor, ...save, key: "homepage.hero.title" }, 403);
  await call({ ...editor, ...save, key: "layout" }, 400);
  await call(
    { ...editor, ...save, key: "banner", value: "https://example.com" },
    400,
  );
  const changed = await call({
    ...admin,
    action: "lock",
    key: "homepage.about.body",
    locked: true,
    revision: 0,
  });
  assert.equal(changed.patch.locked, true);
  await call({ ...editor, ...save }, 403);
  await call({ ...admin, action: "reset", revision: 0 }, 409);
  await call({
    ...editor,
    ...save,
    key: "homepage.about.title",
    revision: 1,
    value: "Hello",
  });
  const unlocked = await call({
    ...admin,
    action: "lock",
    key: "homepage.about.body",
    locked: false,
    revision: 2,
  });
  assert.equal(
    (await call({ ...admin, action: "read" })).state.edits[
      "homepage.about.title"
    ],
    "Hello",
  );
  const result = await call({
    ...editor,
    ...save,
    revision: 3,
    value: save.value + "<script>bad()</script>",
  });
  assert.equal(result.patch.edit, save.value);
  const seen = await call({ ...editor, action: "read" });
  assert.deepEqual(Object.keys(seen).sort(), ["admin", "state"]);
  assert.equal(seen.admin, false);
  const other = await call({ action: "create" });
  assert.deepEqual(other.state.edits, {});
  await call({ ...admin, id: other.id, action: "read" }, 403);
  const restored = await call({ ...admin, action: "reset", revision: 4 });
  assert.deepEqual(restored.state.edits, {});
  assert.deepEqual(restored.state.locks, r.state.locks);
});

test("copy edits preserve paragraphs, reject new formatting and keep literal text", async () => {
  const { id, editor, token } = await call({ action: "create" });
  const save = {
    id,
    token: editor,
    action: "save",
    key: "homepage.newsletter.description",
  };
  await call({ ...save, value: "x".repeat(321) }, 400);
  const plain = await call({ ...save, value: "  Shows\n& <friends>  " });
  assert.equal(plain.patch.edit, "Shows & <friends>");
  const body = { ...save, key: "homepage.founder.body" };
  await call({ ...body, value: "<p><br></p>" }, 400);
  for (const who of [editor, token]) {
    for (const mark of [
      "strong",
      "em",
      "u",
      "s",
      'a href="https://example.org/"',
    ]) {
      await call(
        {
          ...body,
          token: who,
          value: "<p><" + mark + ">Copy</" + mark.split(" ")[0] + "></p>",
        },
        400,
      );
    }
  }
  const value = "<p>First &amp; second<br />line</p><p>More</p>";
  const edited = await call({
    ...body,
    value: value + '<script>bad()</script><img src="x">',
  });
  assert.equal(edited.patch.edit, value);
});

test("public sitemap, detail routes and canonical metadata stay on the React site", async () => {
  const response = await fetch(origin + "/sitemap.xml");
  assert.equal(response.status, 200);
  const paths = Array.from(
    (await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => new URL(m[1]).pathname,
  );
  for (const key of [
    "/",
    "/events/",
    "/artists/",
    "/posts/",
    "/gallery/",
    "/merch/",
    "/contact/",
  ])
    assert.ok(paths.includes(key), key);
  for (const path of paths) {
    const r = await fetch(origin + path);
    assert.equal(r.status, 200, path);
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
    const html = await r.text();
    assert.ok(
      html.includes(
        'rel="canonical" href="https://www.offroutepresents.com' + path + '"',
      ),
      path,
    );
    assert.match(html, /property="og:image"/);
    assert.match(html, /id="main"/);
    assert.equal(html.match(/class="lab-bar"/g)?.length, 1, path);
    assert.doesNotMatch(html, /data-field=/, path);
    assert.match(html, /Contact Off Route/, path);
    assert.doesNotMatch(
      html,
      /src="\/(menu|gallery|newsletter|account-banner)\.js"/,
    );
    assert.doesNotMatch(
      html,
      /<nav[^>]*>[^]*?href="https:\/\/www.offroutepresents.com\/(?:events|gallery|artists)\/"[^]*?<\/nav>/,
    );
  }
});
test("account, upload, receipt, branded 404 and production boundaries", async () => {
  for (const [path, expected] of [
    ["/sign-in/", "upload-signin"],
    ["/reset-password/", "reset-request-link"],
    ["/media-upload/", 'data-upload-mode="signin"'],
    ["/newsletter-received.html", "Thanks for signing up"],
  ]) {
    const res = await fetch(origin + path);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(expected), path);
    if (path.includes("newsletter-received"))
      assert.match(html, /class="lab-bar"/);
    else assert.doesNotMatch(html, /class="lab-bar"/);
  }
  for (const path of [
    "/events/_invalid/",
    "/artists/extra/segment/",
    "/publish",
    "/api/media-upload/chunks/config",
    "/api/published-content",
  ]) {
    const res = await fetch(origin + path);
    assert.equal(res.status, 404, path);
    assert.match(await res.text(), /Lost the trail/);
  }
});
test("only explicitly declared page keys can be saved or locked", async () => {
  const { fields, validKey } = await import("./app/fields.ts");
  const row = await call({ action: "create" });
  const auth = { id: row.id, token: row.token, revision: 0 };
  assert.deepEqual(row.state.edits, {});
  for (const key of Object.keys(fields)) {
    assert.match(key, /^[a-z]+\.[a-z]+\.[a-z]+$/);
    assert.ok(validKey(key));
  }
  for (const key of [
    "tagline",
    "about",
    "banner",
    "name:one",
    "summary:two",
    "artists.one.name",
    "events.card.tickets",
    "events.card.details",
    "events.card.information",
    "posts.card.read",
    "events.detail.ticket",
    "artists.detail.instagram",
    "header.navigation.home",
    "gallery.tile.link",
    "homepage.hero.image",
    "homepage.artists.title.extra",
    "__proto__",
    "constructor",
    ["homepage.hero.title"],
    null,
  ]) {
    assert.equal(validKey(key), false);
    await call({ ...auth, action: "save", key, value: "Changed" }, 400);
    await call({ ...auth, action: "lock", key, locked: true }, 400);
  }
  const current = await call({ ...auth, action: "read" });
  assert.deepEqual(current.state, row.state);
});
test("an opt-in homepage heading has its own value and lock, separate from the listing", async () => {
  const row = await call({ action: "create" });
  const home = "homepage.artists.title",
    listing = "artists.hero.title";
  const admin = { id: row.id, token: row.token },
    editor = { id: row.id, token: row.editor };
  const save = { action: "save", key: home, value: "Our roster" };
  await call({
    ...admin,
    action: "lock",
    key: home,
    locked: true,
    revision: 0,
  });
  await call({ ...editor, ...save, revision: 1 }, 403);
  await call({ ...admin, ...save, revision: 1 });
  const updated = await call({
    ...editor,
    ...save,
    key: listing,
    value: "Artists we love",
    revision: 2,
  });
  assert.deepEqual((await call({ ...editor, action: "read" })).state.edits, {
    [home]: "Our roster",
    [listing]: "Artists we love",
  });
  const restored = await call({
    ...admin,
    ...save,
    value: "Artists",
    revision: 3,
  });
  assert.deepEqual((await call({ ...admin, action: "read" })).state.edits, {
    [listing]: "Artists we love",
  });
  assert.equal(restored.patch.locked, true);
});
test("the banner follows Notion and ignores video records", async () => {
  const { banner, stage } = await import("./app/catalog.ts");
  const gallery = [
    { id: "a", image: "/video.jpg", video: "movie", homepageBanner: true },
    {
      id: "b",
      image: "/cover.jpg",
      alt: "Show",
      homepageBanner: true,
      hideFromGallery: true,
    },
  ];
  assert.deepEqual(banner({ gallery }), { image: "/cover.jpg", alt: "Show" });
  gallery[1].homepageBanner = false;
  assert.equal(banner({ gallery }).image, stage);
});
test("Denver dates, ticket rules, missing dates and artist ordering", async () => {
  const { past, ticket, eventOrder, roster } = await import("./app/catalog.ts");
  const show = { start: "2026-07-04" };
  assert.equal(past(show, new Date("2026-07-05T05:59:59Z")), false);
  assert.equal(past(show, new Date("2026-07-05T06:00:00Z")), true);
  assert.equal(past({ start: "" }), false);
  assert.ok(eventOrder(show, { start: "" }) < 0);
  for (const ticketStatus of ["Cancelled", "canceled", "Sold out", "POSTPONED"])
    assert.equal(
      ticket({ ticket: "https://example.org/", ticketStatus }),
      null,
    );
  assert.equal(
    ticket({ ticket: "https://example.org/", ticketStatus: "Free" }),
    "Event information",
  );
  assert.equal(
    ticket({ ticket: "https://example.org/", start: "2001-01-01" }),
    null,
  );
  assert.equal(ticket({ ticket: "https://example.org/" }), "Get tickets");
  const a = roster({
    artists: [
      { name: "C", order: null },
      { name: "B", slug: "manic-focus" },
      { name: "A", order: 1 },
    ],
  });
  assert.deepEqual(
    a.map((x) => x.name),
    ["A", "B", "C"],
  );
});
test("account callbacks stay restricted and transfer retries resume without resending saved chunks", async (t) => {
  const { allowedAccountPage, accountLandingTarget, completeAccountPassword } =
    await import("./media-upload-account.mjs");
  assert.equal(
    allowedAccountPage(
      "https://react-refactor--off-route-presents.netlify.app/sign-in/",
    ),
    false,
  );
  assert.equal(
    accountLandingTarget(
      "https://off-route-presents.netlify.app/#invite_token=fixture",
    ),
    "/reset-password/#invite_token=fixture",
  );
  assert.equal(
    await completeAccountPassword(
      { updateUser: async () => true },
      { type: "recovery", user: { id: "fixture" } },
      "sample-password",
    ),
    true,
  );
  const { uploader } = await import("./app/media-upload/transfer.mjs");
  const requests = [];
  let retry = true,
    processed = false;
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.ok(url.startsWith("/api/media-upload/"));
    if (url.endsWith("start"))
      return Response.json({ id: "one", chunkSize: 3 });
    if (url.includes("/status?"))
      return Response.json({ state: processed ? "draft" : "transferring" });
    if (url.includes("/chunk?")) {
      const index = Number(new URL(url, origin).searchParams.get("index"));
      requests.push(index);
      if (index === 1 && retry) {
        retry = false;
        return Response.json({ error: "Retry" }, { status: 503 });
      }
    }
    if (url.endsWith("/process")) processed = true;
    return Response.json({});
  });
  const engine = uploader(
    () => {},
    () => assert.fail("Unexpected logout"),
  );
  const entry = { file: new File(["abcdef"], "photo.jpg"), state: "queued" };
  await engine.run([entry], new AbortController());
  assert.equal(entry.state, "failed");
  await engine.run([entry], new AbortController());
  assert.equal(entry.state, "draft");
  assert.deepEqual(requests, [0, 1, 1]);
});

test("last accepted field save wins and never replaces locks or sibling fields", async () => {
  const { id, token, editor } = await call({ action: "create" });
  const key = "homepage.about.title";
  const edit = {
    action: "save",
    key,
    id,
    token: editor,
    revision: 0,
    value: "Brie",
  };
  await call({ ...edit, token, value: "Lou" });
  await call({
    ...edit,
    token,
    action: "lock",
    key: "homepage.about.body",
    locked: true,
  });
  const result = await call(edit);
  assert.equal(result.patch.edit, "Brie");
  assert.equal(
    (await call({ id, token, action: "read" })).state.locks[
      "homepage.about.body"
    ],
    true,
  );
  const other = [
    "homepage.artists.title",
    "homepage.hero.description",
    "events.hero.title",
  ];
  await Promise.all(other.map((key) => call({ ...edit, key })));
  const saved = await call({ id, token, action: "read" });
  for (const name of [key, ...other])
    assert.equal(saved.state.edits[name], "Brie");
  await call({ ...edit, token, action: "lock", locked: true });
  const denied = await call({ ...edit, value: "Should be refused" }, 403);
  assert.equal(denied.patch.edit, "Brie");
  await call({ ...edit, token, action: "lock", locked: false });
  assert.equal(
    (await call({ ...edit, value: "After unlock" })).patch.edit,
    "After unlock",
  );
});

test("show dates, doors, tickets and archive use the venue clock", async () => {
  const { dateParts, venueZone, eventPast, eventTime, ticketLabel } =
    await import("./catalog-rules.mjs");
  const boston = {
    start: "2026-12-18T19:00:00-05:00",
    ticket: "https://example.org",
  };
  assert.equal(eventTime(boston), "7:00 PM local");
  const philly = {
    start: "2026-12-19T22:00:00-05:00",
    doors: "2026-12-19T21:30:00-05:00",
  };
  assert.equal(eventTime(philly), "10:00 PM local");
  assert.equal(eventTime(philly, philly.doors), "9:30 PM local");
  const last = new Date("2026-12-19T04:59:59Z"),
    next = new Date("2026-12-19T05:00:00Z");
  assert.equal(ticketLabel(boston, last), "Get tickets");
  assert.equal(ticketLabel(boston, next), null);
  assert.equal(eventPast({ start: "2026-12-18T20:00:00-07:00" }, next), false);
  assert.equal(
    eventPast(
      { start: "2026-07-04", timeZone: "America/New_York" },
      new Date("2026-07-05T04:00:00Z"),
    ),
    true,
  );
  assert.equal(eventTime({ start: "2026-07-04" }), "");
  const midnight = { start: "2027-01-01T00:15:00+05:30" };
  assert.equal(
    dateParts(midnight.start, venueZone(midnight)).full,
    "Friday, January 1, 2027",
  );
  assert.equal(eventTime(midnight), "12:15 AM local");
  assert.equal(
    eventTime({ start: "2026-07-04T23:00:00Z", timeZone: "America/New_York" }),
    "7:00 PM local",
  );
});

test("Postgres keeps all declared fields, overrides and locks across separate reads", async () => {
  const { fields } = await import("./app/fields.ts");
  const {
    id,
    token,
    editor,
    state: registered,
  } = await call({ action: "create" });
  const edits = {};
  for (const [key, field] of Object.entries(fields)) {
    const value =
      field.kind === "link"
        ? JSON.stringify({ text: "Learn more", url: "/events/" })
        : field.kind === "picture"
          ? JSON.stringify({
              ...JSON.parse(registered.defaults[key]),
              alt: "New alt text",
            })
          : field.rich
            ? `<p>New ${key}</p>`
            : "New " + key;
    await call({ id, token, action: "save", key, value });
    edits[key] = value;
  }
  const key = "homepage.hero.title";
  await call({ id, token, action: "lock", key, locked: false });
  const owner = await call({ id, token, action: "read" });
  assert.equal(owner.editor, editor);
  assert.deepEqual(owner.state.edits, edits);
  assert.equal(owner.state.locks[key], false);
  await call({
    id,
    token: editor,
    action: "save",
    key,
    value: registered.defaults[key],
  });
  delete edits[key];
  const seen = await call({ id, token: editor, action: "read" });
  assert.deepEqual(seen.state.edits, edits);
  assert.equal(seen.state.locks[key], false);
  assert.equal(seen.state.revision, Object.keys(fields).length + 2);
  await call({ id, token, action: "reset", revision: seen.state.revision });
  const reset = await call({ id, token, action: "read" });
  assert.deepEqual(reset.state.edits, {});
  assert.equal(reset.state.locks[key], true);
});

test("links and pictures validate both parts and enforce editor locks", async () => {
  const { id, token, editor } = await call({ action: "create" });
  const key = "collective.jacob.management";
  const save = { id, token: editor, action: "save", key };
  for (const url of [
    "javascript:alert(1)",
    "//example.org",
    "data:text/html,test",
    "https://",
    "/\\example.org",
    "mailto:a@example.com%0D%0Ax",
    "",
  ]) {
    await call({ ...save, value: JSON.stringify({ text: "Click", url }) }, 400);
  }
  const value = JSON.stringify({
    text: "Email the team",
    url: "mailto:hello@example.org",
  });
  const changed = await call({ ...save, value });
  assert.equal(changed.patch.edit, value);
  assert.equal(
    (await call({ id, token, action: "read" })).state.edits[
      "collective.jacob.email"
    ],
    undefined,
  );
  await call({ ...save, action: "lock", token, locked: true });
  await call({ ...save, value }, 403);
  const photo = "homepage.founder.photo";
  for (const src of [
    "https://elsewhere.test/a.jpg",
    "data:image/svg+xml;base64,AA==",
    "data:image/png;base64,AAAA",
    "/Resources/other.png",
  ]) {
    await call(
      {
        ...save,
        key: photo,
        value: JSON.stringify({ src, alt: "Portrait", credit: "" }),
      },
      400,
    );
  }
  await call({ ...save, key: photo, action: "lock", token, locked: true });
  await call({ ...save, key: photo, value: "bad" }, 403);
});

test("unchanged preview polls skip picture data and still check authorization", async () => {
  const { id, token, editor } = await call({ action: "create" });
  const poll = { id, token: editor, action: "read", knownRevision: 0 };
  assert.deepEqual(await call(poll), { unchanged: true });
  await call({ ...poll, token: crypto.randomUUID() }, 403);
  const value = JSON.stringify({
    src: "/Resources/Brand/brie-founder-portrait.jpg",
    alt: "Founder",
    credit: "Test credit",
  });
  await call({
    id,
    token,
    action: "save",
    key: "homepage.founder.photo",
    value,
  });
  const fresh = await call(poll);
  assert.equal(fresh.state.edits["homepage.founder.photo"], value);
  assert.deepEqual(
    await call({ ...poll, knownRevision: fresh.state.revision }),
    { unchanged: true },
  );
});

test("catalog and React properties agree without a workspace or any CMS writes", async () => {
  const { fields, fieldKeys, components, instances, people, content } =
    await import("./app/fields.ts");
  const { state } = await call({ action: "catalog" });
  assert.equal(new Set(components.map((c) => c.id)).size, components.length);
  assert.ok(fieldKeys.length >= 101);
  assert.equal(
    people.find((c) => c.id === "collective.lou").keys.bio,
    "collective.lou.bio",
  );
  assert.equal(
    instances["global.footer"].keys.contactEmail,
    "footer.contact.email",
  );
  for (const key of fieldKeys) {
    const def = fields[key];
    assert.equal(instances[def.instance].keys[def.property], key);
    assert.ok(state.defaults[key]?.length, key);
    assert.equal(content(state, key), state.defaults[key]);
    assert.equal(def.source, "static");
  }
  assert.equal(state.defaults["events.card.tickets"], undefined);
  assert.equal(state.defaults["header.navigation.home"], undefined);
});

test("group locks compose, are server enforced, and never erase saved Fields or child locks", async () => {
  const { id, token, editor } = await call({ action: "create" });
  const key = "collective.lou.bio",
    peer = "collective.megan.name";
  const lock = (scope, locked) =>
    call({ action: "lock", id, token, key, scope, locked });
  const save = (key, status = 200) =>
    call(
      { id, token: editor, action: "save", key, value: "Editor copy" },
      status,
    );
  await save(key);
  await lock("instance", true);
  await save("collective.lou.name", 403);
  await save(peer);
  await lock("type", true);
  await save(peer, 403);
  await save("homepage.founder.title");
  await call(
    { id, token: editor, action: "lock", key, scope: "type", locked: false },
    403,
  );
  await call(
    { id, token, action: "lock", key, scope: "unsupported", locked: true },
    400,
  );
  await call(
    {
      id,
      token,
      action: "lock",
      key: "header.navigation.home",
      scope: "instance",
      locked: true,
    },
    400,
  );
  await lock(undefined, true);
  await lock("instance", false);
  await save("collective.lou.name", 403);
  await lock("type", false);
  await save(key, 403);
  await save("collective.lou.name");
  const read = await call({ id, token, action: "read" });
  assert.equal(read.state.edits[key], "Editor copy");
  assert.deepEqual(read.state.groups, {});
  assert.equal(read.state.locks[key], true);
  const locked = await lock("type", true);
  const old = await call(
    { id, token, action: "reset", revision: read.state.revision },
    409,
  );
  assert.equal(old.state.groups["type:PersonCard"], true);
  const reset = await call({
    id,
    token,
    action: "reset",
    revision: locked.patch.revision,
  });
  assert.deepEqual(reset.state.groups, {});
  assert.equal(reset.state.locks["homepage.hero.title"], true);
  await save(key);
});

test("page reads include only the requested Fields and edits never echo sibling values", async () => {
  const keys = ["homepage.about.title", "footer.brand.tagline"];
  const { id, token, state } = await call({ action: "create", keys });
  assert.deepEqual(Object.keys(state.defaults).sort(), [...keys].sort());
  await call({
    id,
    token,
    action: "save",
    key: "contact.hero.title",
    value: "PRIVATE SIBLING",
  });
  const partial = await call({ id, token, action: "read", keys });
  assert.deepEqual(partial.state.edits, {});
  const r = await call({
    id,
    token,
    action: "save",
    key: keys[0],
    value: "Short",
  });
  assert.deepEqual(r, {
    patch: {
      key: keys[0],
      revision: 2,
      edit: "Short",
      locked: null,
      groups: {},
    },
  });
  await call({ id, token, action: "read", keys: ["events.card.tickets"] }, 400);
});

test("image bytes are private, reusable on metadata edits and absent from page reads and history payloads", async () => {
  const { readFile } = await import("node:fs/promises");
  const data = await readFile("public/Resources/Brand/lou-demaso.webp");
  const key = "collective.lou.photo";
  const { id, token, editor } = await call({ action: "create", keys: [key] });
  const save = { action: "save", id, token: editor, key };
  const initial = {
    alt: "Lou",
    credit: "Test",
    src: "data:image/webp;base64," + data.toString("base64"),
  };
  const result = await call({ ...save, value: JSON.stringify(initial) });
  const photo = JSON.parse(result.patch.edit);
  assert.match(photo.src, /^media:[a-f0-9]{64}$/);
  assert.ok(JSON.stringify(result).length < 512);
  const request = { action: "media", id, token, key, src: photo.src };
  const media = async () =>
    fetch(origin + "/api/preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
  const file = await media();
  assert.equal(file.headers.get("Content-Type"), "image/webp");
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), data);
  await call({ ...request, token: crypto.randomUUID() }, 403);
  await call({ ...request, key: "collective.jacob.photo" }, 404);
  const other = await call({ action: "create", keys: [] });
  await call({ ...request, id: other.id, token: other.token }, 404);
  await call(
    { ...save, id: other.id, token: other.token, value: result.patch.edit },
    400,
  );
  const change = await call({
    ...save,
    value: JSON.stringify({ ...photo, credit: "New" }),
  });
  assert.equal(JSON.parse(change.patch.edit).src, photo.src);
  const read = await call({ action: "read", id, token, keys: [key] });
  assert.deepEqual(JSON.parse(read.state.edits[key]), {
    ...photo,
    credit: "New",
  });
  const patch = await call({
    ...save,
    key: "homepage.about.title",
    value: "Hello",
  });
  assert.ok(JSON.stringify(patch).length < 256);
  await call({ ...save, value: read.state.defaults[key] });
  await call(request, 404);
});

test("visitor bundles omit editing code and unrelated defaults within a gzip budget", async () => {
  const { gzipSync } = await import("node:zlib");
  for (const page of ["/", "/gallery/", "/contact/"]) {
    const html = await (await fetch(origin + page)).text();
    const urls = new Set(
      Array.from(
        html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g),
        (m) => m[1],
      ),
    );
    assert.ok(urls.size >= 3);
    let size = 0;
    for (const url of urls) {
      assert.ok(url.startsWith("/_next/static/"));
      const response = await fetch(origin + url);
      assert.equal(response.status, 200);
      const js = await response.text();
      assert.ok(
        !/Save preview|Editor permissions|ProseMirror|the founder of Off Route|collective\.jacob\.management|Choose photo/.test(
          js,
        ),
        url,
      );
      size += gzipSync(js).length;
    }
    console.log(
      page,
      size,
      "gzip bytes including framework and legacy polyfills",
    );
    assert.ok(size < 205 * 1024, page);
    if (page !== "/")
      assert.doesNotMatch(
        html,
        /the founder of Off Route|collective\.jacob\.management/,
      );
  }
  const asset = await fetch(origin + "/Resources/Brand/lou-demaso.webp");
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("cache-control"), /public, max-age=3600/);
  const scoped = await call({
    action: "catalog",
    keys: ["gallery.hero.title", "footer.brand.tagline"],
  });
  assert.ok(Buffer.byteLength(JSON.stringify(scoped)) < 1024);
});

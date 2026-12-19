import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const devSite = process.env.DEV_SITE_TEST === "1";
const origin = "http://127.0.0.1:3144";
const page = async (path = "/") => {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200, path);
  return response.text();
};
function cookie(id) {
  return (
    "nf_jwt=local." +
    Buffer.from(
      JSON.stringify({ sub: id, exp: Math.ceil(Date.now() / 1000) + 3600 }),
    ).toString("base64url") +
    "." +
    id
  );
}
async function send(body, id, status = 200, source = origin) {
  const res = await fetch(origin + "/api/fields", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: source,
      ...(id ? { Cookie: cookie(id) } : {}),
    },
    body: JSON.stringify(body),
  });
  const txt = await res.text();
  assert.equal(
    res.status,
    status,
    body.action + " " + id + " " + txt.slice(0, 150),
  );
  return JSON.parse(txt);
}
const key = "homepage.hero.title";
if (!devSite)
  assert.doesNotMatch(await page(), /Preview only|No address was submitted/);
const read = { action: "read", keys: [key] };
assert.equal(
  (await fetch(origin + "/api/preview", { method: "POST" })).status,
  404,
);
assert.equal((await fetch(origin + "/api/account")).status, 401);
assert.equal((await fetch(origin + "/api/fields")).status, 200);
for (const path of [
  "/",
  "/artists/",
  "/events/",
  "/posts/",
  "/gallery/",
  "/contact/",
  "/merch/",
  "/artists/sample-artist/",
  "/events/sample-show/",
  "/posts/a-story/",
]) {
  const html = await page(path);
  assert.doesNotMatch(html, /class="lab-bar"|Sign in to preview/);
  assert.equal(html.includes('name="robots" content="noindex'), devSite);
}
if (devSite) {
  assert.equal((await fetch(origin + "/newsletter-form.html")).status, 404);
  assert.match(await page(), /Test submission only/);
} else {
  assert.match(await page("/newsletter-form.html"), /off-route-updates/);
}
for (const path of ["/media-upload/", "/reset-password/", "/sign-in/"])
  assert.match(await page(path), /noindex/);
const form = new URLSearchParams({
  "form-name": "off-route-updates-dev",
  "bot-field": "",
  email: "test@example.invalid",
});
const subscribe = async (body, source = origin) =>
  (
    await fetch(origin + "/api/newsletter", {
      method: "POST",
      headers: { origin: source },
      body,
    })
  ).status;
assert.equal(await subscribe(form), devSite ? 204 : 404);
if (devSite) {
  assert.equal(await subscribe(form, "https://example.invalid"), 403);
  for (const [name, value] of [
    ["email", "bad"],
    ["bot-field", "bot"],
    ["form-name", "off-route-updates"],
  ]) {
    const bad = new URLSearchParams(form);
    bad.set(name, value);
    assert.equal(await subscribe(bad), 400);
  }
}
await send(read, null, 401);
await send(read, "member", 403);
for (const id of ["member", "owner", "staff"]) {
  const headers = { Cookie: cookie(id) };
  const profile = await (
    await fetch(origin + "/api/account", { headers })
  ).json();
  assert.equal(
    profile.role,
    { owner: "admin", staff: "editor", member: null }[id],
  );
  assert.equal(profile.upload, id !== "member");
  const upload = await (
    await fetch(origin + "/media-upload/", { headers })
  ).text();
  assert.equal(upload.includes('id="upload-batch"'), id !== "member");
}
await send(read, "owner", 403, "https://other.invalid");
await send({ action: "reset" }, "owner", 400);
const row = await send(read, "owner");
assert.ok(row.admin && !row.editor && !row.token);
assert.equal((await send(read, "staff")).admin, false);
const save = { action: "save", key, value: "Only on test server" };
await send({ ...save, admin: true, role: "admin" }, "staff", 403);
await send({ ...save, key: "cms.event.title" }, "owner", 400);
await send({ action: "lock", key, locked: false }, "staff", 403);
await send({ action: "lock", key, locked: false }, "owner");
await send(save, "staff");
assert.match(await page(), /Only on test server/);
await send({ ...save, value: "Most recent value" }, "owner");
assert.match(await page(), /Most recent value/);
await send({ ...save, value: row.state.defaults[key] }, "owner");
assert.doesNotMatch(await page(), /Most recent value/);
await send({ action: "lock", key, scope: "instance", locked: true }, "owner");
await send(save, "staff", 403);
await send({ action: "lock", key, scope: "type", locked: true }, "owner");
await send({ action: "lock", key, scope: "instance", locked: false }, "owner");
await send(save, "staff", 403);
await send({ action: "lock", key, scope: "type", locked: false }, "owner");
const { state: snapshot } = await send(read, "staff");
assert.equal(snapshot.locks[key], false);
assert.deepEqual(
  await send({ ...read, knownRevision: snapshot.revision }, "staff"),
  { unchanged: true },
);
const imageKey = "homepage.founder.photo";
const bytes = readFileSync("Resources/Brand/lou-demaso.webp");
const photo = {
  src: "data:image/webp;base64," + bytes.toString("base64"),
  alt: "New test portrait",
  credit: "",
};
const { patch } = await send(
  { action: "save", key: imageKey, value: JSON.stringify(photo) },
  "staff",
);
const url =
  origin +
  "/api/fields?" +
  new URLSearchParams({ key: imageKey, src: JSON.parse(patch.edit).src });
const media = await fetch(url);
assert.equal(media.status, 200);
assert.deepEqual(Buffer.from(await media.arrayBuffer()), bytes);
assert.match(await page(), /New test portrait/);
assert.equal(
  (await fetch(url.replace(imageKey, "collective.lou.photo"))).status,
  404,
);
console.log(
  "PASS release routes, isolation, authorization, locks, shared writes, server rendering and image retrieval",
);

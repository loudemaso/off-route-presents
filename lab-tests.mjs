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
test("workspace isolation, role enforcement, stale drafts and reset", async () => {
  const r = await call({ action: "create" });
  const admin = { id: r.id, token: r.token };
  const editor = { id: r.id, token: r.editor };
  const save = {
    action: "save",
    key: "about",
    value: "<p>hello <strong>there</strong></p>",
    revision: 0,
  };
  await call(save, 401);
  await call({ ...editor, action: "reset" }, 403);
  await call({ ...editor, action: "lock", key: "heading", locked: true }, 403);
  await call({ ...editor, ...save, key: "tagline" }, 403);
  await call({ ...editor, ...save, key: "layout" }, 400);
  await call(
    { ...editor, ...save, key: "banner", value: "https://example.com" },
    400,
  );
  const changed = await call({
    ...admin,
    action: "lock",
    key: "about",
    locked: true,
    revision: 0,
  });
  assert.equal(changed.state.locks.about, true);
  await call({ ...editor, ...save }, 403);
  await call({ ...editor, ...save, key: "heading" }, 409);
  await call({
    ...editor,
    ...save,
    key: "heading",
    revision: 1,
    value: "Hello",
  });
  const unlocked = await call({
    ...admin,
    action: "lock",
    key: "about",
    locked: false,
    revision: 2,
  });
  assert.equal(unlocked.state.edits.heading, "Hello");
  const result = await call({
    ...editor,
    ...save,
    revision: 3,
    value: save.value + "<script>bad()</script>",
  });
  assert.equal(result.state.edits.about, save.value);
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

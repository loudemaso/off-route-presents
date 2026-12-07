import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import { build } from "esbuild";
const compiled = (await build({ entryPoints: ["media-upload-client.js"], bundle: true, write: false, format: "iife" })).outputFiles[0].text;
class Element {
  constructor() { this.children = []; this.events = {}; this.dataset = {}; this.disabled = false; this.hidden = false; this.textContent = ""; this.value = 0; }
  setAttribute() {}
  removeAttribute(name) { delete this[name]; }
  append(...children) { this.children.push(...children); }
  addEventListener(name, fn) { this.events[name] = fn; }
  remove() { this.removed = true; }
  focus() { this.focused = true; }
  click() { this.clicked = true; this.emit("click"); }
  emit(name, event = {}) { return this.events[name]?.({ preventDefault() {}, ...event }); }
}
const until = async predicate => { for (let n = 0; n < 1000 && !predicate(); n++) await new Promise(r => setTimeout(r, 1)); assert.ok(predicate()); };
for (const phase of ["upload", "processing", "retry", "logout"]) test(`Cancel during ${phase} aborts browser work, clears every row and permits a fresh batch without stale callbacks`, async () => {
  const elements = Object.fromEntries(["upload-notice", "upload-fields", "upload-queue", "upload-start", "upload-photos", "upload-batch", "upload-drop", "upload-cancel", "upload-choose", "upload-actions"].map(k => [k, new Element()]));
  const workspace = new Element(); workspace.dataset.uploadMode = "ready";
  const sessions = new Map(), holds = [], events = [];
  const createdURLs = [], revokedURLs = [], lifecycle = {};
  const localURL = { createObjectURL(file) { const url = "blob:local-" + createdURLs.length; createdURLs.push({ url, file }); return url; }, revokeObjectURL(url) { revokedURLs.push(url); } };
  let id = 0, aborted = 0, firstFailed = false, retrying = false, finishPrevious = false, creates = 0;
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });
  const hold = signal => new Promise((resolve, reject) => {
    const abort = () => { aborted++; reject(new DOMException("Cancelled", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    holds.push(() => { signal.removeEventListener("abort", abort); resolve(); });
  });
  const fetch = async (path, options = {}) => {
    const url = new URL(path, "https://test"), action = url.pathname.split("/").at(-1);
    events.push(action);
    if (action === "config") return reply({});
    if (action === "start") { const key = String(++id); sessions.set(key, { state: "transferring", chunks: new Set() }); return reply({ id: key, chunkSize: 2 }); }
    const key = options.body && typeof options.body === "string" ? JSON.parse(options.body).id : url.searchParams.get("id");
    const session = sessions.get(key);
    if (action === "chunk") {
      const index = Number(url.searchParams.get("index"));
      if (key === "1") {
        if (["upload", "logout"].includes(phase) || (phase === "retry" && retrying)) await hold(options.signal);
        if (phase === "retry" && !firstFailed && index === 0) { firstFailed = true; return reply({ error: "Retry this photo" }, 503); }
      }
      session.chunks.add(index); return reply({ received: index });
    }
    if (action === "process") { session.state = "processing"; return new Response(null, { status: 202 }); }
    if (action === "status") {
      if (session.state === "processing") {
        if (phase === "processing" && key === "1" && !finishPrevious) await hold(options.signal);
        session.state = "draft"; creates++;
      }
      return reply({ state: session.state, message: session.state });
    }
    if (action === "cancel") {
      if (session.state === "processing") return reply({ error: "May still finish" }, 409);
      if (session.state === "transferring") session.state = "cancelled";
      session.chunks.clear(); return reply({ state: session.state });
    }
    throw Error("Unexpected " + action);
  };
  vm.runInNewContext(compiled, { document: { querySelector: s => s === "[data-upload-mode]" ? workspace : elements[s.slice(1)], createElement: () => new Element() }, location: { hash: "" }, fetch, crypto: webcrypto, AbortController, DOMException, URL: localURL, addEventListener(name, fn) { lifecycle[name] = fn; }, setTimeout: fn => setImmediate(fn), clearTimeout: clearImmediate, console });
  assert.equal(elements["upload-actions"].hidden, true, "hidden while config loads");
  await until(() => !elements["upload-fields"].disabled);
  assert.equal(elements["upload-actions"].hidden, true, "empty queue actions hidden");
  assert.equal(elements["upload-drop"].hidden, false);
  elements["upload-choose"].emit("click"); assert.equal(elements["upload-photos"].clicked, true);
  const add = name => { elements["upload-photos"].files = [new File(["abcdefghij"], name, { type: "image/png" })]; elements["upload-photos"].emit("change"); };
  add("first.png");
  assert.equal(elements["upload-actions"].hidden, false);
  assert.equal(elements["upload-drop"].hidden, true);
  const queuedCount = elements["upload-queue"].children.length;
  elements["upload-drop"].emit("drop", { dataTransfer: { files: [new File(["extra"], "extra.png", { type: "image/png" })] } });
  assert.equal(elements["upload-queue"].children.length, queuedCount, "hidden drop area cannot add photos");
  const firstPreview = elements["upload-queue"].children[0].children[6];
  assert.equal(firstPreview.src, "blob:local-0");
  assert.equal(firstPreview.alt, "Preview of first.png");
  assert.equal(firstPreview.width, 144);
  assert.equal(firstPreview.height, 144);
  const css = await readFile("styles.css", "utf8");
  assert.match(css, /width:144px; height:144px; object-fit:contain/);
  assert.match(css, /@media \(max-width:480px\)[\s\S]*padding-left:calc\(104px \+ \.75rem\)[\s\S]*width:104px; height:104px/);
  assert.equal(firstPreview.loading, "lazy");
  assert.equal(firstPreview.decoding, "async");
  assert.equal(createdURLs.length, 1);
  assert.equal(events.filter(e => e !== "config").length, 0, "preview makes no request");
  elements["upload-batch"].emit("submit");
  if (phase === "retry") {
    await until(() => !elements["upload-fields"].disabled);
    retrying = true; elements["upload-queue"].children[0].children[3].emit("click");
  }
  await until(() => holds.length > 0);
  assert.equal(createdURLs.length, 1, "retry retains the same preview URL");
  assert.equal(elements["upload-cancel"].disabled, false);
  if (phase === "logout") {
    lifecycle["website-session-ended"]();
    const count = events.length;
    assert.equal(elements["upload-fields"].disabled, true);
    assert.equal(elements["upload-actions"].hidden, true);
    assert.ok(elements["upload-queue"].children.every(row => row.removed));
    assert.ok(aborted > 0);
    assert.deepEqual(revokedURLs, ["blob:local-0"]);
    add("blocked.png"); elements["upload-batch"].emit("submit");
    holds.forEach(release => release()); await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(events.length, count, "logout stops new chunks, jobs, polling and cleanup requests");
    assert.match(elements["upload-notice"].textContent, /website session ended/);
    return;
  }
  elements["upload-cancel"].emit("click");
  assert.equal(elements["upload-actions"].hidden, true, "Cancel hides the action group");
  assert.equal(elements["upload-drop"].hidden, false, "Cancel restores picker");
  assert.ok(elements["upload-queue"].children.every(row => row.removed));
  assert.equal(elements["upload-fields"].disabled, false);
  assert.equal(elements["upload-notice"].textContent, "");
  assert.equal(elements["upload-notice"].hidden, true);
  assert.ok(aborted > 0);
  assert.deepEqual(revokedURLs, ["blob:local-0"]);
  // A new batch may be selected before old requests finish unwinding.
  finishPrevious = true; add("fresh.png"); elements["upload-batch"].emit("submit");
  holds.forEach(release => release());
  await until(() => !elements["upload-fields"].disabled);
  const visible = elements["upload-queue"].children.filter(row => !row.removed);
  assert.equal(visible.length, 1);
  assert.equal(elements["upload-actions"].hidden, false, "completed valid row keeps actions visible");
  assert.equal(elements["upload-drop"].hidden, true, "completed rows keep picker hidden");
  assert.equal(elements["upload-start"].disabled, false);
  assert.equal(elements["upload-start"].textContent, "Finish");
  assert.equal(elements["upload-cancel"].hidden, true);
  assert.equal(elements["upload-cancel"].disabled, false);
  assert.equal(visible[0].children[4].hidden, true, "completed Remove control hidden");
  assert.equal(visible[0].children[5].textContent, "Uploaded");
  assert.equal(creates, phase === "processing" ? 2 : 1);
  assert.equal(id, 2, "no late worker dispatched another session");
  const finishedPreview = visible[0].children[6];
  const beforeHide = finishedPreview.src;
  lifecycle.pagehide(); assert.ok(revokedURLs.includes(beforeHide));
  lifecycle.pageshow(); assert.notEqual(finishedPreview.src, beforeHide);
  assert.ok(!revokedURLs.includes(finishedPreview.src));
  const beforeFinish = events.length, finalURL = finishedPreview.src;
  elements["upload-batch"].emit("submit");
  assert.equal(events.length, beforeFinish, "Finish makes no requests");
  assert.ok(revokedURLs.includes(finalURL));
  assert.equal(elements["upload-actions"].hidden, true);
  assert.equal(elements["upload-drop"].hidden, false);
  assert.equal(elements["upload-start"].textContent, "Upload");
  assert.equal(creates, phase === "processing" ? 2 : 1, "Finish does not change a completed Draft");
  add("remove-me.png");
  const removable = elements["upload-queue"].children.at(-1), removeURL = removable.children[6].src;
  removable.children[4].emit("click");
  assert.ok(revokedURLs.includes(removeURL));
  assert.equal(elements["upload-actions"].hidden, true, "last removal hides actions");
  assert.equal(elements["upload-drop"].hidden, false);
  elements["upload-photos"].files = [new File(["text"], "unsupported.txt", { type: "text/plain" })];
  const beforeInvalid = createdURLs.length;
  elements["upload-photos"].emit("change");
  assert.equal(createdURLs.length, beforeInvalid);
  assert.equal(elements["upload-actions"].hidden, true, "invalid-only queue hides actions");
  assert.equal(elements["upload-drop"].hidden, false, "invalid-only queue permits another selection");
  assert.deepEqual(new Set(revokedURLs), new Set(createdURLs.map(p => p.url)), "all local preview URLs released");
});

import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import { build } from "esbuild";
import { createLimiter, runBounded, transferChunks } from "../media-upload-queue.mjs";
const tick = () => new Promise(setImmediate);
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
const item = (name = "photo", size = 9) => ({ file: new File([new Uint8Array(size)], name, { type: "image/png" }), session: name, chunkSize: 2 });

test("two photo workers share only two chunk slots and progress counts out-of-order acknowledgements", async () => {
  const slot = createLimiter(2), pending = [], progress = new Map();
  let active = 0, peak = 0;
  const photos = [item("a"), item("b"), item("c")];
  const run = runBounded(photos, 2, p => transferChunks(p, async (url) => {
    active++; peak = Math.max(active, peak);
    const d = deferred(); pending.push({ url, d }); await d.promise; active--;
  }, slot, bytes => { const values = progress.get(p) || []; values.push(bytes); progress.set(p, values); }));
  await tick(); assert.equal(active, 2);
  assert.ok(pending.every(p => !p.url.includes("id=c")));
  // Finish the second request first: progress must be two bytes, not offset 4.
  pending.splice(1, 1)[0].d.resolve(); await tick();
  assert.equal(progress.get(photos[0]).at(-1), 2);
  for (let n = 0; n < 30; n++) { pending.splice(0).forEach(p => p.d.resolve()); await tick(); }
  await run;
  assert.equal(peak, 2);
  for (const p of photos) {
    const values = progress.get(p); assert.equal(values.at(-1), 9);
    assert.deepEqual(values, [...values].sort((a, b) => a - b));
  }
});

test("failed chunk waits for sibling requests, stops later chunks, and retry skips acknowledgements", async () => {
  const p = item(), slot = createLimiter(2), held = deferred(), calls = [];
  let settled = false;
  const attempt = transferChunks(p, async url => {
    const i = Number(new URL(url, "https://test/").searchParams.get("index")); calls.push(i);
    if (i === 0) throw Error("network interrupted");
    await held.promise;
  }, slot, () => {}).catch(e => { settled = true; assert.match(e.message, /interrupted/); });
  await tick(); assert.equal(settled, false); assert.deepEqual(calls, [0, 1]);
  held.resolve(); await attempt; assert.deepEqual([...p.received], [1]);
  const retried = [];
  await transferChunks(p, async url => retried.push(Number(new URL(url, "https://test/").searchParams.get("index"))), slot, () => {});
  assert.deepEqual(retried.sort(), [0, 2, 3, 4]);
  assert.equal(p.received.size, 5);
});

// Exercise the actual bundled browser entry, not a second implementation of its scheduler.
class Element {
  constructor() { this.children = []; this.events = {}; this.dataset = {}; this.disabled = false; this.hidden = false; this.textContent = ""; this.value = 0; }
  setAttribute() {}
  removeAttribute(name) { delete this[name]; }
  append(...children) { this.children.push(...children); }
  addEventListener(name, fn) { this.events[name] = fn; }
  remove() { this.removed = true; }
  focus() { this.focused = true; }
  click() { this.clicked = true; return this.emit("click"); }
  emit(name, event = {}) { return this.events[name]?.({ preventDefault() {}, ...event }); }
}
test("browser pipeline overlaps the next transfer with saving, serializes Notion jobs, and recovers one failed photo", async () => {
  const compiled = await build({ entryPoints: ["media-upload-client.js"], bundle: true, write: false, format: "iife" });
  const elements = Object.fromEntries(["upload-notice", "upload-fields", "upload-queue", "upload-start", "upload-photos", "upload-batch", "upload-drop", "upload-cancel", "upload-choose", "upload-actions"].map(k => [k, new Element()]));
  const workspace = new Element(); workspace.dataset.uploadMode = "ready";
  const sessions = new Map(), events = [], saved = new Set();
  let chunkActive = 0, chunkPeak = 0, jobs = 0, jobPeak = 0, fail = true, serial = 0;
  const firstSave = deferred();
  let releaseFirst = false, uncertainPoll = false;
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });
  const fetch = async (path, options = {}) => {
    const url = new URL(path, "https://test"), action = url.pathname.split("/").at(-1);
    if (action === "config") return reply({});
    if (action === "start") {
      const data = JSON.parse(options.body), id = String(({ "a.png":1,"b.png":2,"c.png":3,"d.png":4,"e.png":5,"copy.png":6 })[data.filename] || serial + 1);
      serial++;
      sessions.set(id, { ...data, state: "transferring", chunks: new Set() }); events.push("start:" + id);
      return reply({ id, chunkSize: 2 });
    }
    if (action === "chunk") {
      const id = url.searchParams.get("id"), index = Number(url.searchParams.get("index"));
      chunkActive++; chunkPeak = Math.max(chunkPeak, chunkActive); events.push(`chunk:${id}:${index}`);
      await tick(); chunkActive--;
      if (id === "2" && index === 0 && fail) { fail = false; return reply({ error: "interrupted" }, 503); }
      sessions.get(id).chunks.add(index); return reply({ received: index });
    }
    if (action === "process") {
      const id = JSON.parse(options.body).id, s = sessions.get(id);
      assert.equal(s.chunks.size, Math.ceil(s.size / 2));
      jobs++; jobPeak = Math.max(jobPeak, jobs); s.state = "processing"; events.push("process:" + id);
      return new Response(null, { status: 202 });
    }
    if (action === "status") {
      const id = url.searchParams.get("id"), s = sessions.get(id);
      if (s.state === "processing") {
        if (uncertainPoll) { uncertainPoll = false; return reply({ error: "Status connection interrupted" }, 503); }
        if (id === "1" && !releaseFirst) await firstSave.promise;
        jobs--; s.state = "draft"; saved.add(id); events.push("saved:" + id);
      }
      return reply({ state: s.state, message: s.state });
    }
    throw Error("Unexpected endpoint " + path);
  };
  const context = vm.createContext({ document: { querySelector: s => s === "[data-upload-mode]" ? workspace : elements[s.slice(1)], createElement: () => new Element() }, location: { hash: "" }, fetch, crypto: webcrypto, setTimeout: fn => setImmediate(fn), clearTimeout: clearImmediate, AbortController, DOMException, URL, addEventListener() {}, console });
  vm.runInContext(compiled.outputFiles[0].text, context);
  await tick();
  elements["upload-photos"].files = [new File(["abcdefghij"], "a.png", { type: "image/png" }), new File(["klmnopqrst"], "b.png", { type: "image/png" }), new File(["uvwxyzabcd"], "c.png", { type: "image/png" })];
  elements["upload-photos"].emit("change"); elements["upload-batch"].emit("submit");
  for (let n = 0; n < 1000 && !events.includes("process:1"); n++) await new Promise(r => setTimeout(r, 1));
  assert.ok(events.includes("process:1"));
  for (let n = 0; n < 1000 && !events.some(e => e.startsWith("chunk:3:")); n++) await new Promise(r => setTimeout(r, 1));
  assert.ok(events.some(e => e.startsWith("chunk:3:")), "third photo transfers while first is saving after failed second releases its slot");
  assert.equal(jobPeak, 1); assert.equal(chunkPeak, 2);
  assert.equal(elements["upload-fields"].disabled, true);
  elements["upload-queue"].children[0].children[4].emit("click");
  assert.equal(elements["upload-queue"].children[0].removed, undefined);
  releaseFirst = true; firstSave.resolve();
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(elements["upload-fields"].disabled, false);
  assert.equal(elements["upload-start"].textContent, "Upload");
  assert.equal(elements["upload-cancel"].hidden, false);
  const failed = elements["upload-queue"].children[1];
  assert.equal(failed.children[3].hidden, false);
  failed.children[3].emit("click");
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(elements["upload-start"].textContent, "Finish");
  assert.equal(elements["upload-start"].disabled, false);
  assert.equal(elements["upload-cancel"].hidden, true);
  assert.equal(saved.size, 3); assert.equal(jobPeak, 1); assert.equal(chunkPeak, 2);
  assert.equal(events.filter(e => e === "start:2").length, 1);
  assert.equal(events.filter(e => e === "chunk:2:1").length, 1, "acknowledged sibling is not uploaded again");
  for (const li of elements["upload-queue"].children) assert.equal(li.children[2].value, 100);
  // A lost status response must not turn a serialized pipeline into unbounded jobs.
  uncertainPoll = true;
  elements["upload-photos"].files = [new File(["one more photo"], "d.png", { type: "image/png" }), new File(["another photo"], "e.png", { type: "image/png" })];
  elements["upload-photos"].emit("change"); elements["upload-batch"].emit("submit");
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(events.filter(e => e.startsWith("process:")).length, 5);
  assert.equal(jobPeak, 1, "pending save was confirmed before the next job started");
  elements["upload-batch"].emit("submit");
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(events.filter(e => e.startsWith("process:")).length, 5);
  assert.equal(jobPeak, 1); assert.equal(saved.size, 5);
  elements["upload-photos"].files = [new File(["abcdefghij"], "copy.png", { type: "image/png" })];
  elements["upload-photos"].emit("change"); elements["upload-batch"].emit("submit");
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(elements["upload-queue"].children[5].children[1].textContent, "draft");
  assert.equal(saved.size, 6);
  elements["upload-cancel"].emit("click");
  const identical = new File(["abcdefghij"], "same.png", { type: "image/png" });
  elements["upload-photos"].files = [identical, identical];
  elements["upload-photos"].emit("change"); elements["upload-batch"].emit("submit");
  for (let n = 0; n < 1000 && elements["upload-fields"].disabled; n++) await new Promise(r => setTimeout(r, 1));
  assert.equal(elements["upload-start"].textContent, "Finish");
  const requestsBeforeFinish = events.length;
  elements["upload-batch"].emit("submit");
  assert.equal(events.length, requestsBeforeFinish);
  assert.ok(elements["upload-queue"].children.every(row => row.removed));
  assert.equal(elements["upload-drop"].hidden, false);
  assert.equal(elements["upload-actions"].hidden, true);
  assert.equal(saved.size, 8, "identical same-name files are separate intentional uploads");
});

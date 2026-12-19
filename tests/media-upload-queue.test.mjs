import test from "node:test";
import assert from "node:assert/strict";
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

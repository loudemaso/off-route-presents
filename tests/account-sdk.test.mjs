import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { build } from "esbuild";
import { ACCOUNT_CALLBACK, processAccountCallback, completeAccountPassword, requestAccountRecovery, accountFailureMessage } from "../media-upload-account.mjs";
const accessToken = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ sub: "synthetic-user", exp: 4102444800 })).toString("base64url") + ".synthetic";
const compiled = await build({ stdin: { contents: 'export * from "@netlify/identity"', resolveDir: process.cwd() }, bundle: true, write: false, format: "iife", globalName: "sdk", platform: "browser" });
function fixture({ verifyStatus = 200, updateStatus = 200, recoveryStatus = 200, hash = "#recovery_token=synthetic-recovery" } = {}) {
  const calls = [], stored = new Map();
  const location = new URL(ACCOUNT_CALLBACK + hash);
  const user = { id: "synthetic-user", email: "fixture@example.test", app_metadata: {}, user_metadata: {} };
  const context = vm.createContext({ URL, URLSearchParams, console, document: { cookie: "" },
    window: { location, addEventListener() {} },
    history: { replaceState(_a, _b, path) { location.href = new URL(path, location).href; } },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) },
    setTimeout: () => 1, clearTimeout() {},
    fetch: async (url, options = {}) => {
      const endpoint = new URL(url);
      assert.equal(endpoint.origin, new URL(ACCOUNT_CALLBACK).origin);
      calls.push({ path: endpoint.pathname, method: options.method ?? "GET", options });
      const json = (value, status = 200) => Response.json(value, { status });
      if (endpoint.pathname.endsWith("/verify")) return verifyStatus === 200 ? json({ access_token: accessToken, refresh_token: "synthetic-refresh", expires_in: 3600 }) : json({ msg: "expired synthetic token" }, verifyStatus);
      if (endpoint.pathname.endsWith("/token")) return json({ access_token: accessToken, refresh_token: "synthetic-refresh", expires_in: 3600 });
      if (endpoint.pathname.endsWith("/recover")) return json({}, recoveryStatus);
      if (endpoint.pathname.endsWith("/user")) {
        if (options.method === "PUT" && updateStatus === 401) return new Response("Synthetic protection page", { status: 401, headers: { "Content-Type": "text/html" } });
        return json(user);
      }
      throw Error("Unexpected synthetic request");
    }
  });
  vm.runInContext(compiled.outputFiles[0].text, context);
  return { sdk: context.sdk, calls, stored, location, context };
}
test("real bundled Identity SDK recovers on branch origin and updates only after password submit", async () => {
  const f = fixture();
  const callback = await processAccountCallback(f.sdk, f.location.href);
  assert.equal(callback.type, "recovery");
  assert.equal(f.location.hash, "");
  assert.deepEqual(f.calls.map(c => c.method), ["POST", "GET"]);
  assert.ok([...f.stored.values()].every(value => !value.includes("synthetic-recovery")));
  await completeAccountPassword(f.sdk, callback, "synthetic password only");
  const update = f.calls.at(-1);
  assert.equal(update.method, "PUT");
  assert.equal(update.options.headers.Authorization, "Bearer " + accessToken);
  assert.equal(update.options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(update.options.body), { password: "synthetic password only" });
  assert.ok([...f.stored.values()].every(value => !value.includes("synthetic password only")));
});
test("real SDK missing/expired callbacks cannot produce a password update", async () => {
  const empty = fixture({ hash: "" });
  assert.equal(await processAccountCallback(empty.sdk, empty.location.href), null);
  assert.equal(empty.calls.length, 0);
  const expired = fixture({ verifyStatus: 400 });
  await assert.rejects(processAccountCallback(expired.sdk, expired.location.href));
  assert.equal(expired.calls.length, 1);
  assert.equal(expired.stored.size, 0);
});
test("real SDK wrapped 429 and non-JSON 401 retain safe distinguishable diagnostics", async () => {
  const rate = fixture({ recoveryStatus: 429 });
  await assert.rejects(requestAccountRecovery(rate.sdk, "fixture@example.test", ACCOUNT_CALLBACK), error => {
    assert.match(accountFailureMessage(error, "recovery"), /rate-limiting/);
    return true;
  });
  assert.equal(rate.calls.length, 1, "no automatic retry sends another recovery email");
  const denied = fixture({ updateStatus: 401 });
  const callback = await processAccountCallback(denied.sdk, denied.location.href);
  await assert.rejects(completeAccountPassword(denied.sdk, callback, "synthetic password only"), error => {
    const message = accountFailureMessage(error, "password");
    assert.match(message, /non-Identity access denial/);
    assert.doesNotMatch(message, /Synthetic protection page|synthetic-access|synthetic password/);
    return true;
  });
});

const clientBundle = await build({ entryPoints: ["account-client.js"], bundle: true, write: false, format: "iife", platform: "browser" });
function clientFixture(options, reset = true) {
  const f = fixture(options);
  class Element {
    constructor() { this.hidden = false; this.textContent = ""; this.events = {}; this.parts = {}; this.elements = { email: { value: "fixture@example.test" }, password: { value: "synthetic password only" }, passwordConfirm: { value: "synthetic password only" } }; }
    addEventListener(name, fn) { this.events[name] = fn; }
    querySelector(name) { return this.parts[name] ??= new Element(); }
  }
  const ids = ["upload-notice", "upload-invite", ...(reset ? ["reset-request-link"] : ["upload-signin", "upload-recovery", "upload-recovery-help", "upload-recovery-status"])];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element()]));
  nodes["upload-invite"].hidden = true;
  f.context.document.querySelector = selector => selector === "[data-account-page]" ? new Element() : nodes[selector.slice(1)] ?? null;
  f.context.location = f.location;
  vm.runInContext(clientBundle.outputFiles[0].text, f.context);
  return { ...f, nodes };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 20));
test("bundled reset client shows password form directly after valid callback without email request UI", async () => {
  const f = clientFixture({});
  await settle();
  assert.equal(f.nodes["upload-invite"].hidden, false);
  assert.equal(f.nodes["reset-request-link"].hidden, true);
  assert.equal(f.nodes["upload-recovery"], undefined);
  assert.ok(!f.calls.some(call => call.path.endsWith("/recover")));
  assert.equal(f.location.hash, "");
  const form = f.nodes["upload-invite"];
  await form.events.submit({ preventDefault() {}, currentTarget: form });
  assert.equal(f.calls.at(-1).method, "PUT");
  assert.equal(form.hidden, true);
  assert.equal(form.elements.password.value, "");
  assert.match(f.nodes["upload-notice"].textContent, /password has been saved/);
});
test("bundled reset client missing or expired token offers sign-in recovery without sending email", async () => {
  for (const options of [{ hash: "" }, { verifyStatus: 400 }]) {
    const f = clientFixture(options);
    await settle();
    assert.equal(f.nodes["upload-invite"].hidden, true);
    assert.equal(f.nodes["reset-request-link"].hidden, false);
    assert.ok(!f.calls.some(call => call.path.endsWith("/recover") || call.method === "PUT"));
    assert.doesNotMatch(f.nodes["upload-notice"].textContent, /synthetic-recovery/);
  }
});
test("bundled sign-in client opens Forgot password and requests email only on explicit submission", async () => {
  const f = clientFixture({ hash: "#forgot-password" }, false);
  await settle();
  assert.equal(f.nodes["upload-recovery-help"].open, true);
  assert.equal(f.calls.length, 0);
  assert.equal(typeof f.nodes["upload-signin"].events.submit, "function");
  const form = f.nodes["upload-recovery"];
  await form.events.submit({ preventDefault() {}, currentTarget: form });
  assert.deepEqual(f.calls.map(call => call.path), ["/.netlify/identity/recover"]);
});

test("bundled sign-in still logs in and navigates to uploader without requesting recovery", async () => {
  const f = clientFixture({ hash: "" }, false);
  let destination;
  f.location.replace = path => { destination = path; };
  await settle();
  const form = f.nodes["upload-signin"];
  await form.events.submit({ preventDefault() {}, currentTarget: form });
  assert.equal(destination, "/media-upload/");
  assert.equal(form.elements.password.value, "");
  assert.ok(!f.calls.some(call => call.path.endsWith("/recover")));
});

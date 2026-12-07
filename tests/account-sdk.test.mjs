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
      if (endpoint.pathname.endsWith("/recover")) return json({}, recoveryStatus);
      if (endpoint.pathname.endsWith("/user")) {
        if (options.method === "PUT" && updateStatus === 401) return new Response("Synthetic protection page", { status: 401, headers: { "Content-Type": "text/html" } });
        return json(user);
      }
      throw Error("Unexpected synthetic request");
    }
  });
  vm.runInContext(compiled.outputFiles[0].text, context);
  return { sdk: context.sdk, calls, stored, location };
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

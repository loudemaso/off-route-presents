import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ACCOUNT_CALLBACK,
  allowedAccountPage,
  processAccountCallback,
  requestAccountRecovery,
  completeAccountPassword,
} from "../media-upload-account.mjs";
import { renderAccountPage } from "../account-page.mjs";
import { createAccountPage } from "../netlify/functions/account.mjs";
import { testBuild, testRuntime } from "./media-upload-fixture.mjs";
import { renderUploadPage } from "../media-upload-page.mjs";

test("account callbacks are pinned to the stable protected branch with no arbitrary redirect", async () => {
  assert.equal(
    allowedAccountPage(ACCOUNT_CALLBACK + "#synthetic-test-fragment"),
    true,
  );
  let calls = 0;
  const sdk = {
    handleAuthCallback: async () => {
      calls++;
      return { type: "recovery", user: { id: "mock-user", roles: [] } };
    },
    requestPasswordRecovery: async () => {
      calls++;
    },
  };
  for (const url of [
    "https://off-route-presents.netlify.app/",
    "https://evil.example/media-upload/",
    "https://old--off-route-presents.netlify.app/media-upload/",
  ]) {
    await assert.rejects(processAccountCallback(sdk, url));
    await assert.rejects(
      requestAccountRecovery(sdk, "fixture@example.test", url),
    );
  }
  assert.equal(calls, 0);
  await requestAccountRecovery(sdk, "fixture@example.test", ACCOUNT_CALLBACK);
  assert.equal(calls, 1);
});
test("mock recovery works before intake setup and changes only the password after user submission", async () => {
  const changes = [];
  let requests = 0;
  const callback = { type: "recovery", user: { id: "mock-user", roles: [] } };
  const sdk = {
    handleAuthCallback: async () => callback,
    requestPasswordRecovery: async () => requests++,
    updateUser: async (update) => changes.push(update),
    acceptInvite: async () => {
      throw Error("Not an invite");
    },
  };
  const result = await processAccountCallback(sdk, ACCOUNT_CALLBACK);
  assert.equal(requests, 0);
  assert.equal(changes.length, 0);
  await completeAccountPassword(sdk, result, "synthetic test password");
  assert.deepEqual(changes, [{ password: "synthetic test password" }]);
  assert.deepEqual(callback.user.roles, []);
  await assert.rejects(
    completeAccountPassword(sdk, null, "synthetic test password"),
  );
  await assert.rejects(completeAccountPassword(sdk, result, "short"));
  const html = renderUploadPage({ mode: "setup" });
  assert.doesNotMatch(html, /id="upload-recovery"/);
  assert.ok(!html.includes('href="/sign-in/"'));
  assert.match(html, /id="upload-fields" disabled/);
  assert.match(renderAccountPage(), /id="upload-signin" class="upload-auth" >/);
  assert.doesNotMatch(
    await readFile("media-upload-account.mjs", "utf8"),
    /localStorage|sessionStorage|console\.|signup\(/,
  );
});

test('dedicated account pages are independent of intake credentials and stay branch protected',async()=>{
const handle=createAccountPage({build:testBuild});
for(const path of ['/sign-in/','/reset-password/']) {
const response=await handle(new Request('https://fixture.test'+path),testRuntime);
assert.equal(response.status,200);
assert.equal(response.headers.get('cache-control').includes('no-store'),true);
const html=await response.text();
assert.match(html,/data-account-page/);
assert.doesNotMatch(html,/Media Upload|Media upload|href="\/media-upload\//);
assert.doesNotMatch(html,/id="upload-batch"|id="upload-fields"/);
assert.ok(html.includes('src="/account.js"'));
assert.equal((await handle(new Request('https://fixture.test'+path),{deploy:{context:'production'}})).status,404);
}
const reset=renderAccountPage({reset:true});
assert.doesNotMatch(reset,/id="upload-recovery"|id="upload-recovery-help"|id="upload-signin"/);
assert.match(reset,/href="\/sign-in\/#forgot-password"/);
assert.match(renderAccountPage(),/id="upload-recovery"/);

assert.equal(allowedAccountPage(ACCOUNT_CALLBACK.replace('/reset-password/','/sign-in/')),true);
assert.equal(allowedAccountPage(ACCOUNT_CALLBACK.replace('/reset-password/','/media-upload/')),false);
const client=await readFile('account-client.js','utf8');
assert.doesNotMatch(client,/location\.replace\("\/media-upload\/"\)/);
assert.match(client,/accountFailureMessage\(error, "password"\)/);
assert.doesNotMatch(client,/intakeConfig|MEDIA_UPLOAD_|returnTo|searchParams/);
});

test("shared layout includes anonymous hidden banner above header content with responsive accessible controls", async () => {
  const { layout } = await import("../render.mjs");
  for (const path of ["/", "/events/show/", "/artists/artist/", "/posts/post/", "/media-upload/", "/sign-in/", "/reset-password/"]) {
    const html = layout(path, "Fixture", "<p>Fixture content</p>", "test");
    assert.match(html, /id="account-banner" class="account-banner" hidden/);
    assert.ok(html.indexOf('id="account-banner"') < html.indexOf('class="wrap bar"'));
    assert.match(html, /id="account-logout" type="button">Log out/);
    assert.match(html, /src="\/account-banner.js"/);
    assert.doesNotMatch(html, /Signed in as|Manage account|manage-account/);
  }
  const css = await readFile("styles.css", "utf8");
  assert.match(css, /account-bar[^}]*flex-wrap:wrap/);
  assert.match(css, /account-identity[^}]*overflow-wrap:anywhere/);
  assert.match(css, /account-logout:focus-visible/);
  assert.match(css, /account-banner\[hidden\][^}]*display:none/);
});

test("account pages use plain titles without page hero or invited-account guidance", () => {
  for (const reset of [false, true]) {
    const html = renderAccountPage({ reset });
    assert.match(html, new RegExp("<h1>" + (reset ? "Reset Password" : "Sign In") + "</h1>"));
    assert.doesNotMatch(html, /class="intro"|Private workspace|Welcome back|Sign in with your invited website account/);
    assert.match(html, /class="masthead"/);
    assert.match(html, /id="account-banner"/);
    assert.match(html, /<footer>/);
    assert.match(html, /id="upload-invite"/);
    assert.match(html, /id="upload-notice" role="status" aria-live="polite"/);
    if (!reset) assert.match(html, /id="upload-signin"/);
  }
});

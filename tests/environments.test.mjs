import test from "node:test";
import assert from "node:assert/strict";
import { environments, siteId, target, buildPolicy } from "../environments.mjs";
import { allowedAccountPage } from "../media-upload-account.mjs";
test("only the production main build can select live services", () => {
  const { live, dev } = environments;
  for (const branch of ["main", "dev", "experiment"]) {
    for (const context of ["branch-deploy", "production", "deploy-preview"]) {
      const build = { siteId, branch, context };
      const isLive = context === "production" && branch === "main";
      const isDev = context === "branch-deploy" && branch === "dev";
      assert.equal(target(build), isLive ? live : isDev ? dev : undefined);
      assert.equal(
        buildPolicy(build),
        context === "production" ? (isLive ? live : undefined) : dev,
      );
      assert.equal(buildPolicy({ ...build, siteId: "unrelated" }), undefined);
    }
  }
  for (const key of ["images", "uploads", "workspace"])
    assert.notEqual(live[key], dev[key]);
  assert.notEqual(live.newsletter.name, dev.newsletter.name);
  assert.notEqual(live.newsletter.path, dev.newsletter.path);
  assert.equal(
    allowedAccountPage(
      "https://feature-gallery--off-route-presents.netlify.app/sign-in/",
    ),
    false,
  );
});

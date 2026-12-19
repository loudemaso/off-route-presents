// Package only the services that Next doesn't own. No build-time CMS access.
import { mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
const { NETLIFY, SITE_ID, DEPLOY_ID, CONTEXT, BRANCH, COMMIT_REF } =
  process.env;
export const production = CONTEXT === "production";
export const release =
  production ||
  (!NETLIFY &&
    process.env.RELEASE_TEST === "1" &&
    process.env.DEV_SITE_TEST !== "1");
if (
  NETLIFY &&
  (!DEPLOY_ID ||
    SITE_ID !== "c6219a62-546a-47c1-8bc1-d670378ec22c" ||
    (production
      ? BRANCH !== "main"
      : !["branch-deploy", "deploy-preview"].includes(CONTEXT)))
)
  throw Error("Unexpected Netlify build context");
mkdirSync("generated", { recursive: true });
writeFileSync(
  "generated/deployment.mjs",
  "export const deployment = " +
    JSON.stringify({
      context: CONTEXT,
      branch: BRANCH,
      siteId: SITE_ID,
      deployId: DEPLOY_ID,
      commit: COMMIT_REF,
    }) +
    ";\n",
);
mkdirSync("netlify/runtime", { recursive: true });
for (const name of [
  "publish-content",
  "notion-events",
  "media-chunks",
  "media-process-background",
  "published-catalog",
  "content-image",
  "share-image",
]) {
  const path = "netlify/runtime/" + name + ".mjs";
  if (release) copyFileSync("netlify/functions/" + name + ".mjs", path);
  else rmSync(path, { force: true });
}
mkdirSync("public", { recursive: true });
const formPath = "public/newsletter-form.html";
if (release)
  writeFileSync(
    formPath,
    `<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><title>Newsletter</title></head>
<body><form name="off-route-updates" method="POST" data-netlify="true" netlify-honeypot="bot-field" hidden>
<input name="bot-field"><input name="email" type="email" required></form></body></html>`,
  );
else rmSync(formPath, { force: true });
writeFileSync(
  "generated/assets.mjs",
  "export const assetVersion = " + JSON.stringify(DEPLOY_ID || "test") + ";\n",
);

// Package only the services that Next doesn't own. No build-time CMS access.
import { mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
const { NETLIFY, SITE_ID, DEPLOY_ID, CONTEXT, BRANCH, COMMIT_REF } =
  process.env;
import { buildPolicy, environments, siteId } from "../environments.mjs";
// Exercise the hosted dev target in the isolated release suite, including
// all server-side authorization checks that depend on the branch.
const build =
  !NETLIFY && process.env.DEV_SITE_TEST === "1"
    ? {
        siteId,
        branch: environments.dev.branch,
        context: environments.dev.context,
      }
    : { siteId: SITE_ID, branch: BRANCH, context: CONTEXT };
export const selected = NETLIFY
  ? buildPolicy(build)
  : process.env.RELEASE_TEST === "1" && process.env.DEV_SITE_TEST !== "1"
    ? environments.live
    : environments.dev;
if (!selected || (NETLIFY && !DEPLOY_ID))
  throw Error("No environment configured for this deployment");
export const release = selected === environments.live;
mkdirSync("generated", { recursive: true });
writeFileSync(
  "generated/deployment.mjs",
  "export const deployment = " +
    JSON.stringify({
      ...build,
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
  if (selected.publish || name.startsWith("media-"))
    copyFileSync("netlify/functions/" + name + ".mjs", path);
  else rmSync(path, { force: true });
}
mkdirSync("public", { recursive: true });
const formPath = "public/newsletter-form.html";
if (release)
  writeFileSync(
    formPath,
    `<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><title>Newsletter</title></head>
<body><form name="${selected.newsletter.name}" method="POST" data-netlify="true" netlify-honeypot="bot-field" hidden>
<input name="bot-field"><input name="email" type="email" required></form></body></html>`,
  );
else rmSync(formPath, { force: true });

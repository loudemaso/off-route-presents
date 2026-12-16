import { favicon } from "./favicon.mjs";
import { errorPage, newsletterReceipt } from "./render.mjs";
import { cp, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { build } from "esbuild";
import { createHash } from "node:crypto";

// Code builds never read Notion or modify published content.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const size of [16, 32, 64]) await writeFile("dist/off-route-" + size + ".png", await favicon(size));
await mkdir("generated", { recursive: true });
// Non-secret build metadata is bundled with Functions; BRANCH and CONTEXT are not runtime variables.
const deployment = {
  context: process.env.CONTEXT || null,
  branch: process.env.BRANCH || null,
  siteId: process.env.SITE_ID || null,
  deployId: process.env.DEPLOY_ID || null,
  commit: process.env.COMMIT_REF || null,
};
await writeFile(
  "generated/deployment.mjs",
  "export const deployment = " + JSON.stringify(deployment) + ";\n",
);
const version = createHash("sha256")
  .update(await readFile("styles.css"))
  .digest("hex")
  .slice(0, 12);
await writeFile(
  "generated/assets.mjs",
  `export const assetVersion = ${JSON.stringify(version)};\n`,
);
await writeFile("dist/404.html", errorPage(404,version));
await writeFile("dist/newsletter-received.html", newsletterReceipt(version));
for (const file of [
  "styles.css",
  "menu.js",
  "newsletter.js",
  "gallery.js",
  "Resources/Brand/megan-hamilton-live.jpg",
  "Resources/Brand/lou-demaso.webp",
  "Resources/Brand/jacob-butler.jpg",
  "Resources/Brand/brie-founder-portrait.jpg",
  "Resources/Brand/off-route-white-wordmark.png",
  "Resources/Placeholders/forest-dance-floor.webp",
  "Resources/Type/shrikhand.ttf",
  "Resources/Type/OFL.txt",
  "Resources/Type/figtree.woff2",
  "Resources/Type/Figtree-OFL.txt",
  "Resources/Brand/press.svg",
  "Resources/Brand/edge.svg",
  "Resources/Brand/turn.svg",
  "Resources/Brand/road-record.svg",
]) {
  await mkdir("dist/" + file.split("/").slice(0, -1).join("/"), {
    recursive: true,
  });
  await cp(file, "dist/" + file);
}

await build({
  entryPoints: { "media-upload": "media-upload-client.js", account: "account-client.js", "account-banner": "account-banner.js" },
  splitting: true,
  bundle: true,
  platform: "browser",
  format: "esm",
  outdir: "dist",
  minify: true,
});

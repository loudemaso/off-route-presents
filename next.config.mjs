import { mkdirSync, copyFileSync, existsSync } from "node:fs";
const { NETLIFY, BRANCH, CONTEXT, DEPLOY_ID } = process.env;
if (
  CONTEXT === "production" ||
  (NETLIFY &&
    (BRANCH !== "puck-lab" || CONTEXT !== "branch-deploy" || !DEPLOY_ID))
) {
  throw Error("Preview only. Build this on the puck-lab branch or locally.");
}
mkdirSync("public", { recursive: true });
for (const file of [
  "styles.css",
  "menu.js",
  "Resources/Brand/off-route-white-wordmark.png",
  "Resources/Brand/edge.svg",
  "Resources/Brand/press.svg",
  "Resources/Brand/lou-demaso.webp",
  "Resources/Brand/megan-hamilton-live.jpg",
  "Resources/Brand/jacob-butler.jpg",
  "Resources/Brand/brie-founder-portrait.jpg",
  "Resources/Type/figtree.woff2",
  "Resources/Type/shrikhand.ttf",
  "Resources/Type/OFL.txt",
  "Resources/Type/Figtree-OFL.txt",
]) {
  if (!existsSync(file)) continue;
  mkdirSync("public/" + file.split("/").slice(0, -1).join("/"), {
    recursive: true,
  });
  copyFileSync(file, "public/" + file);
}
export default {
  devIndicators: false,
  poweredByHeader: false,
  env: { LAB_DEPLOY: NETLIFY ? DEPLOY_ID : "local" },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

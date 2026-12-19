import { favicon } from "./favicon.mjs";
import { writeFileSync } from "node:fs";
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { release } from "./scripts/platform.mjs";
const { NETLIFY, DEPLOY_ID, CONTEXT, BRANCH } = process.env;
// Only the persistent dev branch is an account environment. PR previews
// and experimental branches retain isolated, simulated sessions.
const devSite = NETLIFY
  ? CONTEXT === "branch-deploy" && BRANCH === "dev"
  : process.env.DEV_SITE_TEST === "1";
mkdirSync("public", { recursive: true });
for (const file of [
  "styles.css",
  "Resources/Placeholders/forest-dance-floor.webp",
  "Resources/Brand/turn.svg",
  "Resources/Brand/road-record.svg",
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
for (const size of [16, 32, 64]) {
  const target = "public/off-route-" + size + ".png";
  if (!existsSync(target)) writeFileSync(target, await favicon(size));
}
export default {
  skipTrailingSlashRedirect: true,
  devIndicators: false,
  poweredByHeader: false,
  env: {
    SITE_MODE: release ? "live" : devSite ? "dev" : "lab",
    LAB_DEPLOY: NETLIFY ? DEPLOY_ID : "local",
  },
  async headers() {
    return [
      {
        source: "/Resources/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, must-revalidate",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          ...(!release
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
            : []),
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

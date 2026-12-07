import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createNotionClient, importPhoto } from "../media-import.mjs";
const [folder, configFile] = process.argv.slice(2);
if (
  !folder ||
  !configFile ||
  !process.env.NOTION_GALLERY_SOURCE ||
  !process.env.NOTION_TOKEN
)
  throw Error(
    "Usage: node scripts/import-gallery.mjs FOLDER CONFIG.json with NOTION_TOKEN and NOTION_GALLERY_SOURCE",
  );
const metadata = JSON.parse(await readFile(configFile, "utf8"));
const client = createNotionClient(process.env.NOTION_TOKEN);
// CLI runs sequentially; Notion's Import ID remains the durable dedupe index across runs.
const receipts = {
  getWithMetadata: async () => null,
  setJSON: async () => ({ modified: true }),
};
let failed = 0;
for (const filename of (await readdir(folder)).sort()) {
  if (!/\.(jpe?g|png|webp|gif|avif)$/i.test(filename)) continue;
  try {
    const result = await importPhoto({
      bytes: await readFile(join(folder, filename)),
      filename,
      metadata,
      source: process.env.NOTION_GALLERY_SOURCE,
      client,
      receipts,
      maxBytes: 20 * 1024 * 1024,
      allowedFormats: ["jpeg", "png", "webp", "gif", "avif"],
    });
    console.log(filename + ": " + result.state);
  } catch (error) {
    failed++;
    console.error(filename + ": " + error.message);
  }
}
if (failed) process.exitCode = 1;

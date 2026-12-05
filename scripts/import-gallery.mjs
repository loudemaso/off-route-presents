import { readFile, readdir } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { createHash } from "node:crypto";
import { api } from "../notion.mjs";
const [folder, configFile] = process.argv.slice(2);
if (!folder || !configFile || !process.env.NOTION_GALLERY_SOURCE)
  throw Error(
    "Usage: node scripts/import-gallery.mjs FOLDER CONFIG.json with NOTION_TOKEN and NOTION_GALLERY_SOURCE",
  );
const config = JSON.parse(await readFile(configFile, "utf8"));
const source = process.env.NOTION_GALLERY_SOURCE;
const types = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};
for (const filename of (await readdir(folder)).sort()) {
  const type = types[extname(filename).toLowerCase()];
  if (!type) continue;
  const bytes = await readFile(join(folder, filename));
  const hash = createHash("sha256").update(bytes).digest("hex");
  const existing = await api(`data_sources/${source}/query`, {
    filter: { property: "Import ID", rich_text: { equals: hash } },
  });
  if (existing.results.length) {
    console.log(`Already imported ${filename}`);
    continue;
  }
  if (bytes.length > 20 * 1024 * 1024)
    throw Error(`${filename} exceeds the batch import limit of 20 MB`);
  const upload = await api("file_uploads", {
    mode: "single_part",
    filename,
    content_type: type,
  });
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), filename);
  const sent = await fetch(
    `https://api.notion.com/v1/file_uploads/${upload.id}/send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
        "Notion-Version": "2025-09-03",
      },
      body: form,
    },
  );
  if (!sent.ok) throw Error(`Upload failed for ${filename}: ${sent.status}`);
  const properties = {
    Name: {
      title: [{ text: { content: basename(filename, extname(filename)) } }],
    },
    Status: { status: { name: "Draft" } },
    Upload: {
      files: [
        { name: filename, type: "file_upload", file_upload: { id: upload.id } },
      ],
    },
    "Import ID": { rich_text: [{ text: { content: hash } }] },
    Credit: {
      rich_text: config.credit ? [{ text: { content: config.credit } }] : [],
    },
  };
  for (const name of ["Events", "Artists", "Posts"])
    properties[name] = {
      relation: (config[name.toLowerCase()] || []).map((id) => ({ id })),
    };
  await api("pages", {
    parent: { type: "data_source_id", data_source_id: source },
    properties,
  });
  console.log(`Imported ${filename}`);
}

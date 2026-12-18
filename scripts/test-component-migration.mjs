import { NetlifyDB } from "@netlify/database-dev";
import { site, fields, components, fieldKeys, base } from "../app/fields.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Isolated in-memory PostgreSQL. Exercise the upgrade from the original schema.
const db = new NetlifyDB();
const folder = "netlify/database/migrations";
await db.start();
try {
  await db.applyMigrations(folder, "0001");
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO field_workspaces VALUES ($1,$2,'owner','guest',17)",
    [site, id],
  );
  for (const [key, value, lock] of [
    ["homepage.hero.title", "Existing headline", false],
    ["homepage.hero.accent", null, true],
    [
      "collective.lou.website",
      JSON.stringify({ url: "https://example.org", text: "My link" }),
      true,
    ],
    [
      "homepage.founder.photo",
      JSON.stringify({
        src: "data:image/webp;base64,ZmFrZQ==",
        alt: "Existing",
        credit: "Sample",
      }),
      false,
    ],
    ["homepage.about.body", "<p>Existing <strong>copy</strong></p>", false],
  ])
    await db.query(
      "INSERT INTO content_fields(site_id,workspace_id,field_key,value,locked,updated_by) VALUES ($1,$2,$3,$4,$5,'admin')",
      [site, id, key, value, lock],
    );
  const snapshot = async () =>
    (
      await db.query(
        "SELECT * FROM content_fields JOIN field_workspaces USING(site_id,workspace_id) ORDER BY field_key",
      )
    ).rows;
  const before = await snapshot();
  await db.applyMigrations(folder);
  const { readdir } = await import("node:fs/promises");
  for (let f of (await readdir(folder))
    .sort()
    .filter((f) => f.endsWith("_register_components.sql"))) {
    const text = await readFile(folder + "/" + f, "utf8");
    await db.exec(text);
    await db.exec(text);
  }
  assert.deepEqual(await snapshot(), before);
  assert.equal(
    (await db.query("SELECT * FROM content_history")).rows.length,
    5,
  );
  const all = (
    await db.query(
      "SELECT * FROM site_fields JOIN site_components USING (site_id,instance_id)",
    )
  ).rows;
  assert.ok(all.length >= fieldKeys.length);
  for (const key of fieldKeys) {
    const f = fields[key],
      r = all.find((r) => r.field_key === key);
    assert.deepEqual(
      [
        r.default_value,
        r.kind,
        r.default_locked,
        r.instance_id,
        r.component_type,
        r.property_name,
        r.max_length,
        r.source,
      ],
      [
        f.value,
        f.kind,
        !!base.locks[key],
        f.instance,
        f.type,
        f.property,
        f.max,
        "static",
      ],
      key,
    );
  }
  console.log(
    "Upgrade and replay passed:",
    components.length,
    "instances,",
    fieldKeys.length,
    "Fields, all existing rows preserved",
  );
} finally {
  await db.stop();
}

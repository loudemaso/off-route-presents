// Manual migration only. Builds and webhook handlers never change schemas.
import { pathToFileURL } from "node:url";
import { api, sources } from "../notion.mjs";
import { feedbackSchema } from "../publication-feedback.mjs";

export async function prepareSchema(client, targets, apply = false) {
  const plan = [];
  for (const [kind, id] of Object.entries(targets)) {
    const path = "data_sources/" + id;
    const { properties } = await client(path);
    const missing = {};
    for (const [name, def] of Object.entries(feedbackSchema)) {
      const current = properties[name];
      if (!current) {
        missing[name] = def;
        continue;
      }
      if (
        current.type !== Object.keys(def)[0] ||
        (def.select &&
          def.select.options.some(
            (x) => !current.select.options.some((o) => o.name === x.name),
          ))
      )
        throw Error(
          kind + " has incompatible " + name + ". No schema changes made.",
        );
    }
    plan.push({ kind, path, missing });
  }
  if (apply)
    for (const { path, missing } of plan) {
      if (Object.keys(missing).length)
        await client(path, { properties: missing }, "PATCH");
    }
  return plan.map(({ kind, missing }) => ({
    kind,
    fields: Object.keys(missing),
  }));
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const apply = process.argv.includes("--apply");
  if (apply && (process.env.NETLIFY || process.env.CI))
    throw Error("Run the migration manually outside deployments.");
  console.log(
    apply ? "Added fields" : "Dry run, missing fields",
    await prepareSchema(api, sources, apply),
  );
}

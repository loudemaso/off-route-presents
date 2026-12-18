import { fields, fieldKeys, type State } from "../fields";
import { publicWorkspace, read } from "../api/preview/store";
export type PublicValues = State["edits"];
// Send only differences from the bundled defaults. Private controls, locks
// and workspace credentials never enter a public server-rendered snapshot.
export async function publicFields(): Promise<PublicValues> {
  const entry = await read(publicWorkspace, "", fieldKeys, -1, "editor");
  if (!entry?.authorized || !entry.state)
    throw Error("Missing public workspace");
  const values: PublicValues = {};
  for (const key of fieldKeys) {
    const value = entry.state.edits[key] ?? entry.state.defaults[key];
    if (value !== undefined && value !== fields[key].value) values[key] = value;
  }
  return values;
}

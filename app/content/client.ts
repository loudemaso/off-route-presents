import { scopeId, type State, type Key, type Access } from "../fields.ts";
export type Patch = {
  key: Key;
  revision: number;
  edit: string | null;
  locked: boolean | null;
  groups: State["groups"];
};
export function applyPatch(old: State, p: Patch) {
  if (p.revision < old.revision) return old;
  const { key, revision } = p;
  const edits = { ...old.edits },
    locks = { ...old.locks },
    groups = { ...old.groups };
  if (p.edit === null) delete edits[key];
  else edits[key] = p.edit;
  if (p.locked === null) delete locks[key];
  else locks[key] = p.locked;
  for (const scope of ["instance", "type"] as const) {
    const id = scopeId(key, scope);
    if (p.groups[id]) groups[id] = true;
    else delete groups[id];
  }
  return { ...old, revision, edits, locks, groups };
}

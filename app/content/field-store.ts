import type { Key, State } from "../fields.ts";
export type PointAction = "hover" | "leave" | "focus";
export type Controls = {
  editing: boolean;
  working?: (open: boolean) => void;
  linkHost?: import("react").RefObject<HTMLDivElement | null>;
  locked?: (k: Key) => boolean;
  selected: Key | null;
  occurrence: string;
  previewValue: string;
  point: (field: Key, instance: string, action: PointAction) => void;
  tap: (field: Key, instance: string) => void;
  admin: boolean;
  state: State;
  active: Key | null;
  busy: boolean;
  begin: (field: Key, instance: string) => void;
  change: (value: string) => void;
};
type Listener = () => void;
// One store per React root. The set of mounted consumers is the page's query,
// including temporary components like the gallery viewer and the shared footer.
export function createFieldStore() {
  let current: Controls | null = null;
  const mounted = new Map<Key, Set<Listener>>();
  const changes = new Set<Listener>();
  let scope: Key[] = [];
  const snapshots = new Map<Key, Controls>();
  const commands = {
    point: (k: Key, i: string, action: PointAction) =>
      current?.point(k, i, action),
    tap: (k: Key, i: string) => current?.tap(k, i),
    begin: (k: Key, i: string) => current?.begin(k, i),
    change: (v: string) => current?.change(v),
  };
  function changed() {
    scope = [...mounted.keys()].sort();
    changes.forEach((fn) => fn());
  }
  function subscribe(key: Key, fn: Listener) {
    const list = mounted.get(key) ?? new Set<Listener>();
    list.add(fn);
    if (!mounted.has(key)) {
      mounted.set(key, list);
      changed();
    }
    return () => {
      list.delete(fn);
      if (!list.size) {
        mounted.delete(key);
        snapshots.delete(key);
        changed();
      }
    };
  }
  function get(key: Key) {
    if (!current) return null;
    const previous = snapshots.get(key);
    const selected = current.selected === key ? key : null;
    const occurrence = selected ? current.occurrence : "";
    const previewValue = current.active === key ? current.previewValue : "";
    if (
      previous &&
      previous.editing === current.editing &&
      previous.selected === selected &&
      previous.occurrence === occurrence &&
      previous.active === current.active &&
      previous.previewValue === previewValue &&
      previous.admin === current.admin &&
      previous.busy === current.busy &&
      previous.state.edits[key] === current.state.edits[key] &&
      previous.state.defaults[key] === current.state.defaults[key] &&
      previous.locked?.(key) === current.locked?.(key)
    )
      return previous;
    const snapshot = {
      ...current,
      ...commands,
      selected,
      occurrence,
      previewValue,
    };
    snapshots.set(key, snapshot);
    return snapshot;
  }
  return {
    subscribe,
    get,
    scope: () => scope,
    watch: (fn: Listener) => {
      changes.add(fn);
      return () => {
        changes.delete(fn);
      };
    },
    update(next: Controls) {
      const old = current;
      current = next;
      // On a keystroke notify only the active key. Scope and other subscriptions
      // stay stable. Selection and permission changes compare per-key snapshots.
      if (
        old &&
        old.state === next.state &&
        old.editing === next.editing &&
        old.busy === next.busy &&
        old.admin === next.admin &&
        old.active === next.active &&
        old.selected === next.selected &&
        old.occurrence === next.occurrence
      ) {
        if (next.active && next.previewValue !== old.previewValue)
          mounted.get(next.active)?.forEach((fn) => fn());
        return;
      }
      mounted.forEach((listeners, k) => {
        const prev = snapshots.get(k);
        if (get(k) !== prev) listeners.forEach((fn) => fn());
      });
    },
  };
}

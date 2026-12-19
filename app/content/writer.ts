import type { useWorkspace } from "./workspace";
import { useRef } from "react";
import { scopeId, type Key, type LockScope } from "../fields";

import { applyPatch } from "./client";

import { post } from "./transport";
export function useWriter(
  {
    session,
    state,
    setState,
    setBusy,
    resync,
    setRefresh,
  }: ReturnType<typeof useWorkspace>,
  say: (message: string) => void,
) {
  const writing = useRef(false);
  async function update(
    action: "save" | "lock",
    key?: Key,
    scope?: LockScope,
    value?: string,
  ) {
    if (session === undefined || writing.current) return false;
    const group = scope && key ? scopeId(key, scope) : null;
    writing.current = true;
    setBusy(true);
    say("");
    try {
      const r = await post({
        action,
        revision: state.revision,
        key,
        ...(action === "lock" && key
          ? {
              scope,
              locked: group ? !state.groups[group] : !state.locks[key],
            }
          : { value }),
      });
      if (r.state)
        setState((prev) =>
          r.state.revision >= prev.revision ? r.state : prev,
        );
      if (r.patch) {
        setState((prev) => applyPatch(prev, r.patch));
        // A skipped revision might belong to another Field. Reconcile the page
        // before treating this revision as the baseline for future polls.
        if (r.patch.revision > state.revision + (r.error ? 0 : 1)) {
          resync.current = true;
          setRefresh((n) => n + 1);
        }
      }
      if (r.error) {
        say(r.error);
        return false;
      }
      if (action === "lock" && key)
        say(
          (group ?? key) +
            ((group ? r.patch.groups[group] : r.patch.locked)
              ? " locked"
              : " unlocked"),
        );
      else say("Saved");
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to save");
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  return update;
}

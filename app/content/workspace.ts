"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import { type Key, type State } from "../fields";
import { post, type Session } from "./transport";
import type { View } from "../account-toolbar";

const base: State = {
  revision: 0,
  defaults: {},
  groups: {},
  edits: {},
  locks: {},
};
// The page owns a snapshot. The active draft remains separate from revalidation.
// No timers or writes are started until a real workspace exists.
export function useWorkspace(
  mounted: Key[],
  extraFields: Key[],
  view: View,
  utility: boolean,
  active: Key | null,
  signedIn: boolean,
  say: (s: string) => void,
) {
  const [session, setSession] = useState<Session>();
  const [state, setState] = useState<State>(base);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const resync = useRef(false);
  const editing = signedIn && !utility && view !== "browse";
  const owner = !!session?.admin;
  const admin = view === "admin" && owner;
  const keys = useMemo(
    () => (editing ? [...new Set([...mounted, ...extraFields])] : mounted),
    [mounted, editing, extraFields],
  );
  // Discard obsolete route loads, even when a previous request finishes last.
  useEffect(() => {
    if (!keys.length || !signedIn || utility) return;
    let cancelled = false;
    async function load() {
      const r = await post({ action: "read", keys });
      if (cancelled) return;
      if (r.error) throw Error(r.error);
      if (r.state.revision >= state.revision) resync.current = false;
      setState((prev) => (r.state.revision >= prev.revision ? r.state : prev));
      setSession({ admin: r.admin });
    }
    load().catch((e) => {
      if (!cancelled) say(e.message);
    });
    return () => {
      cancelled = true;
    };
  }, [keys, refresh, signedIn, utility]);

  useEffect(() => {
    if (!session || busy || (active && admin)) return;
    let stopped = false;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const r = await post({
          action: "read",
          keys,
          knownRevision: resync.current ? -1 : state.revision,
        });
        if (!stopped && r.state) {
          resync.current = false;
          setState((old) => (old.revision <= r.state.revision ? r.state : old));
        }
      } catch {
        /* A save will report connection errors without losing the draft. */
      }
    };
    window.addEventListener("focus", poll);
    const timer = setInterval(poll, 15000);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [session, keys, busy, active, admin, state.revision]);

  return {
    state,
    session,
    busy,
    owner,
    admin,
    editing,
    setState,
    setBusy,
    keys,
    resync,
    setRefresh,
  };
}

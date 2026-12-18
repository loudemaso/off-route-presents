"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import { type Key, type State } from "../fields";
import {
  credentials,
  createWorkspace,
  forgetExpired,
  post,
  type Session,
} from "./transport";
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
  setView: (v: View) => void,
  say: (s: string) => void,
) {
  const [session, setSession] = useState<Session | null>();
  const [state, setState] = useState<State>(base);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const resync = useRef(false);
  const editing = !utility && view !== "visitor";
  const owner = session === null || !!session?.admin;
  const admin = view === "admin" && owner;
  const keys = useMemo(
    () => (editing ? [...new Set([...mounted, ...extraFields])] : mounted),
    [mounted, editing, extraFields],
  );
  const token =
    view === "editor" && session?.admin ? session.editor : session?.token;

  // Discard obsolete route loads, even when a previous request finishes last.
  useEffect(() => {
    if (!keys.length) return;
    let cancelled = false;
    async function load() {
      const { access, guest } = credentials();
      const r = access
        ? await post({ ...access, action: "read", keys })
        : await post({ action: "catalog", keys });
      if (cancelled) return;
      if (access && !guest && r.status === 404) {
        forgetExpired();
        setSession(null);
        setState(base);
        setRefresh((n) => n + 1);
        return;
      }
      if (r.error) throw Error(r.error);
      if (r.state.revision >= state.revision) resync.current = false;
      setState((prev) => (r.state.revision >= prev.revision ? r.state : prev));
      setSession((prev) =>
        prev !== undefined
          ? prev
          : access
            ? { ...access, admin: r.admin, editor: r.editor }
            : null,
      );
      if (guest && !utility && session === undefined) setView("editor");
    }
    load().catch((e) => {
      if (!cancelled) say(e.message);
    });
    return () => {
      cancelled = true;
    };
  }, [keys, refresh, utility]);

  // Repack old uploads in bounded batches. A storage outage leaves every
  // unconverted original intact and a later visit resumes the work.
  useEffect(() => {
    if (!session) return;
    let stopped = false;
    async function migrate() {
      let more = true,
        changed = false;
      while (!stopped && more) {
        const r = await post({
          action: "migrate",
          id: session!.id,
          token: session!.token,
        });
        if (r.error) throw Error(r.error);
        more = r.more;
        changed ||= r.changed;
      }
      if (!stopped && changed) setRefresh((n) => n + 1);
    }
    // Cleanup is independent of the photo transfer. A storage failure can
    // retry on a subsequent owner visit without blocking editing.
    if (session.admin)
      post({ action: "maintain", id: session.id, token: session.token }).catch(
        () => {},
      );
    migrate().catch(() => {
      if (!stopped)
        say(
          "Photo transfer paused. Your saved photos are safe. Reload to retry.",
        );
    });
    return () => {
      stopped = true;
    };
  }, [session]);
  useEffect(() => {
    if (!session || busy || (active && admin)) return;
    let stopped = false;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const r = await post({
          action: "read",
          id: session.id,
          token,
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
  }, [session, keys, busy, active, token, admin, state.revision]);

  async function workspace() {
    if (session) return session;
    if (session === undefined)
      throw Error("Preview unavailable. Reload to reconnect.");
    const created = await createWorkspace();
    setSession(created);
    return created;
  }
  async function copyLink() {
    if (!owner || view === "editor" || busy) return;
    setBusy(true);
    try {
      const access = await workspace();
      await navigator.clipboard.writeText(
        location.origin +
          location.pathname +
          "#editor=" +
          access.id +
          "." +
          access.editor,
      );
      say("Editor link copied");
    } catch {
      say("Could not copy the link. Use the Editor view here.");
    } finally {
      setBusy(false);
    }
  }
  return {
    state,
    session,
    busy,
    owner,
    admin,
    editing,
    copyLink,
    workspace,
    setState,
    setBusy,
    keys,
    resync,
    setRefresh,
  };
}

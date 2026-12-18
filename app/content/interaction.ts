"use client";
import { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import { isLocked, content, type Key, type State } from "../fields";

// Workspace refreshes never replace the current input.
export function useDraft() {
  const [active, setActive] = useState<Key | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  function finish() {
    setActive(null);
    setDraft("");
  }
  return { active, setActive, draft, setDraft, finish };
}
export function useSelection(
  { active, setActive, setDraft }: ReturnType<typeof useDraft>,
  {
    state,
    busy,
    editing,
    admin,
  }: { state: State; busy: boolean; editing: boolean; admin: boolean },
  say: (message: string) => void,
) {
  const [instance, setInstance] = useState("");
  const [selection, setSelection] = useState<{
    key: Key;
    tapped: boolean;
  } | null>(null);
  const selected = active ?? selection?.key ?? null;
  const locked = (k: Key) => isLocked(state, k) && !admin;
  function point(key: Key, occurrence: string) {
    if (!active && !busy) {
      setInstance(occurrence);
      setSelection({ key, tapped: false });
    }
  }
  function tap(key: Key, occurrence: string) {
    if (active || busy) return;
    // Mount and focus inside the second user gesture, including on mobile Safari.
    if (selection?.key === key && selection.tapped && instance === occurrence)
      flushSync(() => begin(key, occurrence));
    else {
      setInstance(occurrence);
      setSelection({ key, tapped: true });
    }
  }
  function begin(k: Key, occurrence: string) {
    if (!editing || active || busy || locked(k)) return;
    if (state.defaults[k] === undefined) {
      say("Field is loading. Try again in a moment.");
      return;
    }
    say("");
    setSelection(null);
    setInstance(occurrence);
    setActive(k);
    setDraft(content(state, k));
  }

  return {
    instance,
    selection,
    setSelection,
    selected,
    locked,
    point,
    tap,
    begin,
  };
}

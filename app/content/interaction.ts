"use client";
import { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import type { PointAction } from "./field-store";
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
  const [activeInstance, setActiveInstance] = useState("");
  const [selection, setSelection] = useState<{
    key: Key;
    occurrence: string;
    source: "hover" | "focus" | "tap";
  } | null>(null);
  const instance = active ? activeInstance : selection?.occurrence ?? "";
  const selected = active ?? selection?.key ?? null;
  const locked = (k: Key) => isLocked(state, k) && !admin;
  function point(key: Key, occurrence: string, action: PointAction) {
    if (action === "leave") {
      // A late exit must not clear another occurrence, keyboard focus or a tap.
      setSelection((current) =>
        current?.source === "hover" &&
        current.key === key &&
        current.occurrence === occurrence
          ? null
          : current,
      );
    } else if (!active && !busy) {
      setSelection({ key, occurrence, source: action });
    }
  }
  function tap(key: Key, occurrence: string) {
    if (active || busy) return;
    // Mount and focus inside the second user gesture, including on mobile Safari.
    if (
      selection?.key === key &&
      selection.source === "tap" &&
      instance === occurrence
    )
      flushSync(() => begin(key, occurrence));
    else setSelection({ key, occurrence, source: "tap" });
  }
  function begin(k: Key, occurrence: string) {
    if (!editing || active || busy || locked(k)) return;
    if (state.defaults[k] === undefined) {
      say("Field is loading. Try again in a moment.");
      return;
    }
    say("");
    setSelection(null);
    setActiveInstance(occurrence);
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

"use client";
import { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import type { PointAction } from "./field-store";
import { isLocked, content, type Key, type State } from "../fields";

// Workspace refreshes never replace the current input.
export function useDraft() {
  const [source, setSource] = useState<{ key: Key; value: string } | null>(null);
  const active = source?.key ?? null;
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

  function start(key: Key, value: string) {
    setSource({ key, value });
    setDraft(value);
  }
  function finish() {
    setSource(null);
    setDraft("");
  }
  const dirty = !!source && source.value !== draft;
  return { active, start, draft, setDraft, dirty, finish };
}
export function useSelection(
  { active, start }: ReturnType<typeof useDraft>,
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
  const locked = (k: Key) => !admin && isLocked(state, k);
  // A permission refresh can remove a target before it receives pointerleave.
  const blocked = !!selection && locked(selection.key);
  useEffect(() => {
    if (blocked) setSelection(null);
  }, [blocked]);
  const selected = active ?? (blocked ? null : selection?.key ?? null);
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
    start(k, content(state, k));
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

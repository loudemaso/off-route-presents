"use client";
import { useEffectEvent, useLayoutEffect } from "react";
// Keep the paths to Fields and the toolbar live. Suspend their siblings at
// every level, including the layout outside <main>, without remounting them.
export function useEditIsolation(
  editing: boolean,
  onOutside: (() => void) | null,
) {
  const handleOutside = useEffectEvent(() => {
    if (!onOutside) return false;
    onOutside();
    return true;
  });
  useLayoutEffect(() => {
    if (!editing) return;
    const controls = ".lab-field, .lab-bar";
    const suspended = new Set<HTMLElement>();
    function isolate(parent: Element) {
      for (const child of parent.children) {
        if (
          !(child instanceof HTMLElement) ||
          child.inert ||
          child.matches(controls + ", script, style, link, template")
        )
          continue;
        if (child.querySelector(controls)) isolate(child);
        else {
          child.inert = true;
          suspended.add(child);
        }
      }
    }
    function restore() {
      for (const element of suspended) element.inert = false;
      suspended.clear();
    }
    // Async sections and portals can appear during Edit. Ignore changes inside
    // the editor itself (typing, formatting, status text and account menus).
    const observer = new MutationObserver((changes) => {
      if (
        changes.every(
          ({ target }) => target instanceof Element && target.closest(controls),
        )
      )
        return;
      restore();
      isolate(document.body);
    });
    isolate(document.body);
    observer.observe(document.body, { childList: true, subtree: true });

    // Wait for a click so scrolling or dragging a text selection cannot exit.
    const inside = ".lab-field.editing, .lab-bar";
    let startedOutside = false;
    function press(event: PointerEvent) {
      startedOutside =
        event.target instanceof Element && !event.target.closest(inside);
    }
    document.addEventListener("pointerdown", press, true);

    // Inert blocks user input. Also guard synthetic activation and links in
    // formatted drafts, while leaving the editor's link form functional.
    function guard(event: Event) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(".lab-bar")) return;
      // Consume the exit click before it can open another field or follow a link.
      const consumed =
        event.type === "click" &&
        event.isTrusted &&
        startedOutside &&
        !target.closest(inside) &&
        handleOutside();
      if (
        !consumed &&
        target.closest(".lab-field") &&
        !target.closest("a[href]")
      )
        return;
      event.preventDefault();
      event.stopPropagation();
    }
    const events = ["click", "auxclick", "submit"];
    for (const type of events) document.addEventListener(type, guard, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", press, true);
      for (const type of events)
        document.removeEventListener(type, guard, true);
      restore();
    };
  }, [editing]);
}

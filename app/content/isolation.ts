"use client";
import { useLayoutEffect } from "react";
// Keep the paths to Fields and the toolbar live. Suspend their siblings at
// every level, including the layout outside <main>, without remounting them.
export function useEditIsolation(editing: boolean) {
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

    // Inert blocks user input. Also guard synthetic activation and links in
    // formatted drafts, while leaving the editor's link form functional.
    function guard(event: Event) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(".lab-bar")) return;
      if (target.closest(".lab-field") && !target.closest("a[href]")) return;
      event.preventDefault();
      event.stopPropagation();
    }
    const events = ["click", "auxclick", "submit"];
    for (const type of events) document.addEventListener(type, guard, true);
    return () => {
      observer.disconnect();
      for (const type of events)
        document.removeEventListener(type, guard, true);
      restore();
    };
  }, [editing]);
}

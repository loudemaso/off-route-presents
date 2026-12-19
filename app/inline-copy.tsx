"use client";

import { useLayoutEffect, useRef, type HTMLAttributes } from "react";
import type { FieldProps } from "./field-body";

export type ClickPosition = { left: number; top: number };

// Keep the browser selection and undo stack intact. React owns the element,
// but only the browser writes its text nodes for the lifetime of this draft.
export function InlineCopy({
  as: Tag = "span",
  initial,
  selectAll,
  limit,
  multiline,
  point,
  change,
  busy,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: FieldProps["as"];
  initial: string;
  selectAll?: boolean;
  limit: number;
  multiline?: boolean;
  point?: ClickPosition;
  change: (next: string) => void;
  busy: boolean;
}) {
  const host = useRef<HTMLElement | null>(null);
  const start = useRef({ initial, point, selectAll });
  useLayoutEffect(() => {
    const node = host.current!;
    const { initial, point, selectAll } = start.current;
    node.textContent = initial;
    node.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(node);
    if (!selectAll) range.collapse(false);
    if (!selectAll && point) {
      const position = document.caretPositionFromPoint?.(point.left, point.top);
      const hit = position
        ? null
        : document.caretRangeFromPoint?.(point.left, point.top);
      const text = position?.offsetNode ?? hit?.startContainer;
      if (text && node.contains(text)) {
        range.setStart(text, position?.offset ?? hit!.startOffset);
        range.collapse(true);
      }
    }
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    function beforeInput(e: InputEvent) {
      if (e.isComposing) return;
      if (
        e.inputType.startsWith("format") ||
        e.inputType.startsWith("insertFromDrop") ||
        (!multiline &&
          ["insertParagraph", "insertLineBreak"].includes(e.inputType))
      ) {
        e.preventDefault();
      }
      if (
        e.data &&
        e.inputType === "insertText" &&
        (node.textContent?.length ?? 0) -
          (window.getSelection()?.toString().length ?? 0) +
          e.data.length >
          limit
      ) {
        e.preventDefault();
      }
    }
    node.addEventListener("beforeinput", beforeInput);
    return () => node.removeEventListener("beforeinput", beforeInput);
  }, [limit, multiline]);

  function read(node: HTMLElement) {
    let text = (node.textContent ?? "").replace(/\u00a0/g, " ");
    if (!multiline) text = text.replace(/[\r\n]+/g, " ");
    if (text.length > limit) {
      text = text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
      node.textContent = text;
      getSelection()?.collapse(node, node.childNodes.length);
    }
    change(text);
  }
  return (
    <Tag
      {...props}
      ref={(node) => {
        host.current = node;
      }}
      role="textbox"
      aria-multiline={!!multiline}
      aria-readonly={busy}
      contentEditable={busy ? false : multiline ? "plaintext-only" : true}
      onInput={(event) => {
        if (!(event.nativeEvent as InputEvent).isComposing)
          read(event.currentTarget);
      }}
      onCompositionEnd={(event) => read(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (
          (!multiline && event.key === "Enter") ||
          ((event.ctrlKey || event.metaKey) &&
            ["b", "i", "u", "k"].includes(event.key.toLowerCase()))
        )
          event.preventDefault();
      }}
      onDrop={(event) => event.preventDefault()}
      onPaste={(event) => {
        event.preventDefault();
        if (busy) return;
        const current = event.currentTarget.textContent ?? "";
        const room =
          limit - current.length + (getSelection()?.toString().length ?? 0);
        const raw = event.clipboardData.getData("text/plain");
        const text = multiline
          ? raw.replace(/\r\n?/g, "\n")
          : raw.replace(/[\r\n]+/g, " ");
        // Insert text through the browser's undoable editing command, never HTML.
        if (room > 0 && text)
          document.execCommand(
            "insertText",
            false,
            text.slice(0, room).replace(/[\uD800-\uDBFF]$/, ""),
          );
      }}
    />
  );
}

"use client";
import { useLayoutEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import HardBreak from "@tiptap/extension-hard-break";
import Bold from "@tiptap/extension-bold";
import Italic from "@tiptap/extension-italic";
import Underline from "@tiptap/extension-underline";
import Strike from "@tiptap/extension-strike";
import Link from "@tiptap/extension-link";
import { UndoRedo } from "@tiptap/extensions";
import { validDestination } from "./fields";

// Keep existing paragraph structure and marks when editing older workspaces.
// No formatting commands, shortcuts, Markdown transforms or automatic links.
const noKeys = { addKeyboardShortcuts: () => ({}) };
const extensions = [
  Document,
  Paragraph,
  Text,
  HardBreak,
  UndoRedo,
  Bold.extend(noKeys),
  Italic.extend(noKeys),
  Underline.extend(noKeys),
  Strike.extend(noKeys),
  Link.extend(noKeys).configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { target: null, rel: null, class: null },
    isAllowedUri: validDestination,
  }),
];
export default function ParagraphCopy({
  field,
  value,
  change,
  immediate = false,
  linkHost,
  working,
}: {
  field: string;
  value: string;
  change: (value: string) => void;
  immediate?: boolean;
  linkHost?: RefObject<HTMLDivElement | null>;
  working?: (open: boolean) => void;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const editor = useEditor({
    extensions,
    immediatelyRender: immediate,
    shouldRerenderOnTransaction: true,
    content: value,
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": field,
        "aria-multiline": "true",
      },
      scrollThreshold: { top: 16, bottom: 96, left: 0, right: 0 },
      scrollMargin: { top: 16, bottom: 104, left: 0, right: 0 },
      handleDOMEvents: {
        beforeinput: (_, e) => {
          if (!e.inputType?.startsWith("format")) return false;
          e.preventDefault();
          return true;
        },
        drop: (_, e) => {
          e.preventDefault();
          return true;
        },
        paste: (view, event) => {
          event.preventDefault();
          const text = event.clipboardData?.getData("text/plain");
          if (!text) return true;
          const lines = text.replace(/\r\n?/g, "\n").split("\n");
          const tr = view.state.tr;
          if (lines.length === 1) tr.insertText(text);
          else {
            const { schema } = view.state;
            const blocks = lines.map((line) =>
              schema.nodes.paragraph.create(
                null,
                line ? schema.text(line) : undefined,
              ),
            );
            const doc = schema.nodes.doc.create(null, blocks);
            tr.replaceSelection(doc.slice(1, doc.content.size - 1, true));
          }
          view.dispatch(tr.scrollIntoView());
          return true;
        },
      },
      handleKeyDown: (_, e) =>
        (e.ctrlKey || e.metaKey) &&
        ["b", "i", "u", "k"].includes(e.key.toLowerCase()),
    },
    onUpdate: ({ editor }) => change(editor.isEmpty ? "" : editor.getHTML()),
  });
  useLayoutEffect(() => {
    setHost(linkHost?.current ?? null);
  }, [linkHost]);
  const editingURL = address !== null;
  useLayoutEffect(() => {
    if (!editor) return;
    const reset = () => setAddress(null);
    editor.on("selectionUpdate", reset);
    return () => {
      editor.off("selectionUpdate", reset);
    };
  }, [editor]);
  useLayoutEffect(() => {
    working?.(editingURL);
    return () => working?.(false);
  }, [editingURL, working]);
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.focus({ preventScroll: true });
    function reveal() {
      if (
        !editor ||
        editor.isDestroyed ||
        !editor.isFocused ||
        !editor.state.selection.empty
      )
        return;
      const caret = editor.view.coordsAtPos(editor.state.selection.from);
      const viewport = window.visualViewport;
      const top = (viewport?.offsetTop ?? 0) + 16;
      const bottom =
        (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - 108;
      if (caret.top < top || caret.bottom > bottom)
        window.scrollBy({
          top: caret.top - (top + bottom) / 2,
          behavior: "instant",
        });
    }
    const frame = requestAnimationFrame(reveal);
    window.visualViewport?.addEventListener("resize", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.visualViewport?.removeEventListener("resize", reveal);
    };
  }, [editor]);
  if (!editor) return <span>Opening editor…</span>;
  const href = editor.getAttributes("link").href;
  // Only a caret inside an existing link may change that link's destination.
  const existing = editor.state.selection.empty && typeof href === "string";
  const close = () => {
    setAddress(null);
    editor.commands.focus();
  };
  return (
    <div className="rich-copy">
      {host &&
        existing &&
        createPortal(
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (address === null || !validDestination(address)) return;
              editor
                .chain()
                .focus()
                .extendMarkRange("link")
                .setLink({ href: address.trim() })
                .run();
              setAddress(null);
            }}
          >
            {address === null ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setAddress(href)}
              >
                Edit existing URL
              </button>
            ) : (
              <>
                <input
                  type="text"
                  autoFocus
                  aria-label="Link address"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={2048}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") close();
                  }}
                />
                <button disabled={!validDestination(address)}>Apply</button>
                <button type="button" onClick={close}>
                  Close
                </button>
              </>
            )}
          </form>,
          host,
        )}
      <EditorContent className="formatted" editor={editor} />
    </div>
  );
}

"use client";

import { useLayoutEffect, useState } from "react";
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

function allowedLink(href: string) {
  return /^(https?:\/\/|mailto:)\S+$/i.test(href) && URL.canParse(href);
}

// Match the preview API's paragraph and inline formatting allowlist.
const extensions = [
  Document,
  Paragraph,
  Text,
  HardBreak,
  Bold,
  Italic,
  Underline,
  Strike,
  UndoRedo,
  Link.configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { target: null, rel: null, class: null },
    isAllowedUri: allowedLink,
  }),
];

export default function RichText({
  field,
  value,
  change,
  immediate = false,
}: {
  immediate?: boolean;
  field: string;
  value: string;
  change: (value: string) => void;
}) {
  const [link, setLink] = useState<string | null>(null);
  const editor = useEditor({
    extensions,
    // Only a warmed, synchronous touch gesture needs focus during mount.
    immediatelyRender: immediate,
    shouldRerenderOnTransaction: true,
    content: value,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": field,
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => change(editor.isEmpty ? "" : editor.getHTML()),
  });
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.focus({ preventScroll: true });
    editor.view.dom.scrollIntoView({ block: "center", behavior: "instant" });
  }, [editor]);

  if (!editor) return <span>Opening editor…</span>;
  const linked = editor.isActive("link");
  const href = link?.trim() ?? "";
  return (
    <div className="rich-copy">
      <div className="copy-tools" role="group" aria-label="Text formatting">
        {(["bold", "italic", "underline", "strike"] as const).map((mark) => (
          <button
            key={mark}
            type="button"
            aria-pressed={editor.isActive(mark)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleMark(mark).run()}
          >
            {mark === "strike"
              ? "Strikethrough"
              : mark[0].toUpperCase() + mark.slice(1)}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={link !== null}
          disabled={editor.state.selection.empty && !linked}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            setLink(
              link === null ? (editor.getAttributes("link").href ?? "") : null,
            )
          }
        >
          Link
        </button>
        {linked && (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              setLink(null);
            }}
          >
            Unlink
          </button>
        )}
      </div>
      {link !== null && (
        <form
          className="copy-tools"
          onSubmit={(event) => {
            event.preventDefault();
            if (!allowedLink(href)) return;
            editor
              .chain()
              .focus()
              .extendMarkRange("link")
              .setLink({ href })
              .run();
            setLink(null);
          }}
        >
          <input
            autoFocus
            type="url"
            aria-label="Link address"
            placeholder="https:// or mailto:"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
          <button disabled={!allowedLink(href)}>Apply</button>
          <button
            type="button"
            onClick={() => {
              setLink(null);
              editor.commands.focus();
            }}
          >
            Close
          </button>
        </form>
      )}
      <EditorContent className="formatted" editor={editor} />
    </div>
  );
}

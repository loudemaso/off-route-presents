"use client";
import { useMemo, useEffect, useRef } from "react";
import { Puck, type Config } from "@puckeditor/core";
import "@puckeditor/core/no-external.css";

export default function Inline({
  value,
  formatted,
  change,
}: {
  value: string;
  formatted: boolean;
  change: (v: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const config = useMemo<Config>(
    () => ({
      components: {
        Copy: {
          fields: {
            copy: formatted
              ? {
                  type: "richtext",
                  contentEditable: true,
                  options: {
                    heading: false,
                    blockquote: false,
                    code: false,
                    codeBlock: false,
                    horizontalRule: false,
                    bulletList: false,
                    orderedList: false,
                    textAlign: false,
                  },
                }
              : { type: "text", contentEditable: true },
          },
          render: ({ copy }) => <div className="inline-copy">{copy}</div>,
        },
      },
    }),
    [formatted],
  );
  const data = useMemo(
    () => ({
      content: [{ type: "Copy", props: { id: "home-copy", copy: value } }],
    }),
    [],
  );
  useEffect(() => {
    let attempts = 0;
    const id = setInterval(() => {
      const el = box.current?.querySelector<HTMLElement>(
        formatted ? ".tiptap, .ProseMirror" : "span[contenteditable]",
      );
      if (el) {
        el.tabIndex = 0;
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: "center", behavior: "instant" });
        clearInterval(id);
      }
      if (++attempts > 80) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="puck-wrap" ref={box}>
      <Puck
        config={config}
        data={data}
        iframe={{ enabled: false }}
        permissions={{
          drag: false,
          insert: false,
          duplicate: false,
          delete: false,
        }}
        overrides={{
          componentOverlay: ({ children }) => <>{children}</>,
          actionBar: () => <></>,
        }}
        onChange={(d) => {
          const text = d.content[0]?.props.copy;
          if (typeof text === "string") change(text);
        }}
      >
        <Puck.Preview />
      </Puck>
    </div>
  );
}

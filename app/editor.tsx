"use client";

import { useDraft, useSelection } from "./content/interaction";
import { useEditIsolation } from "./content/isolation";
import type { EditorOptions } from "./site-frame";
import { useWriter } from "./content/writer";
import { FieldBody } from "./field-body";
import {
  LeftControl,
  SaveControl,
  EditorMenu,
  FieldViewer,
  type EditorControls,
} from "./editing-tools";
import { useControls, usePublishControls } from "./content/subscriptions";

import { FieldPanel } from "./field-panel";

import { InstagramIcon } from "./ui";
import { compoundValue } from "./fields";
import dynamic from "next/dynamic";
import { flushSync } from "react-dom";
import AccountToolbar, { Icon } from "./account-toolbar";

import { useState, useEffect, useRef, useId, type ReactNode } from "react";
import { base, fields, isLocked, content, type Key } from "./fields";
const ParagraphCopy = dynamic(() => import("./rich-text"), {
  ssr: false,
  loading: () => <span>Opening editor…</span>,
});
function centerControl(control: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!control) return;
  if (control instanceof HTMLTextAreaElement) fitDescription(control);
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: "center", behavior: "instant" });
}

function fitDescription(control: HTMLTextAreaElement) {
  control.style.height = "auto";
  control.style.height = control.scrollHeight + "px";
}

// Each component opts in only the static copy it owns. The same key is the
// accessible button text, storage key and API permission boundary.
export function Editable({
  field,
  as: Tag = "span",
  className,
  children,
  id,
}: {
  field: Key;
  className?: string;
  children?: ReactNode;
  as?: "h3" | "strong" | "span" | "em" | "p" | "h1" | "h2" | "div";
  id?: string;
}) {
  const editor = useControls(field);
  const instance = useId();
  const touch = useRef(false);
  const warmed = useRef<typeof ParagraphCopy | null>(null);
  const [readyRich, setReadyRich] = useState<typeof ParagraphCopy | null>(null);
  const ParagraphEditor = readyRich ?? ParagraphCopy;
  const spec = fields[field];
  const panel = spec.kind === "picture";
  const paragraph = spec.rich;
  const link = spec.kind === "link";

  const editable =
    editor?.editing &&
    editor.state.defaults[field] !== undefined &&
    (editor.admin || !isLocked(editor.state, field));
  const saved = content(editor?.state ?? base, field);
  // Native controls own their caret. Mirror drafts only into other occurrences
  // or into the preview of an image.
  const value =
    editable &&
    editor.active === field &&
    (panel || editor.occurrence !== instance)
      ? editor.previewValue
      : saved;
  const body = (
    <FieldBody
      field={field}
      as={Tag}
      className={className}
      id={id}
      kind={spec.kind}
      appearance={spec.appearance}
      value={value}
      original={editor?.state.defaults[field] ?? spec.value}
      editing={!!editor?.editing}
    >
      {children}
    </FieldBody>
  );
  if (!editable) return body;
  const { active, busy, begin, change, selected, point, tap } = editor;
  const open = active === field && editor.occurrence === instance;
  const destination = link && open ? JSON.parse(editor.previewValue) : null;
  const plain = {
    "aria-label": field,
    className: "native-copy",
    defaultValue: editor.previewValue,
    readOnly: busy,
    maxLength: spec.max,
    ref: centerControl,
  };
  const Box = spec.block
    ? "div"
    : Tag === "span" || Tag === "em" || Tag === "strong"
      ? "span"
      : "div";
  return (
    <Box
      className={
        "lab-field" +
        (open
          ? " editing"
          : selected === field && editor.occurrence === instance
            ? " pointed"
            : "")
      }
      data-field={field}
      data-occurrence={instance}
      data-instance={spec.instance}
      data-component-type={spec.type}
      data-tag={Tag}
      data-kind={spec.kind}
      data-panel={panel || undefined}
    >
      {!open || panel ? (
        <Box
          className="target"
          role="button"
          aria-label={field}
          aria-disabled={busy || !!active}
          tabIndex={active || busy ? undefined : 0}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" && !touch.current)
              point(field, instance, "hover");
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") point(field, instance, "leave");
          }}
          onPointerDown={(event) => {
            touch.current =
              event.pointerType === "touch" || event.pointerType === "pen";
          }}
          onTouchStart={() => {
            touch.current = true;
          }}
          onPointerCancel={() => {
            touch.current = false;
          }}
          onFocus={(event) => {
            if (!touch.current && event.currentTarget.matches(":focus-visible"))
              point(field, instance, "focus");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              begin(field, instance);
            }
          }}
          onClick={(event) => {
            event.preventDefault();
            // A tap can end in a compatibility MouseEvent, even with detail=0.
            // Classify the gesture once. Only click can transition into editing.
            const kind = (event.nativeEvent as PointerEvent).pointerType;
            const direct =
              touch.current ||
              kind === "touch" ||
              kind === "pen" ||
              (!kind && window.matchMedia("(pointer: coarse)").matches);
            touch.current = false;
            if (!direct) return begin(field, instance);
            if (paragraph && !busy && !active) {
              if (warmed.current) {
                const component = warmed.current;
                flushSync(() => setReadyRich(() => component));
              } else {
                // Warm the client-only editor on selection without mounting or focusing it.
                void import("./rich-text")
                  .then((m) => {
                    warmed.current = m.default;
                  })
                  .catch(() => {});
              }
            }
            tap(field, instance);
          }}
        >
          {body}
          {panel && (
            <span className="photo-hint" aria-hidden="true">
              <Icon name="picture" />
            </span>
          )}
        </Box>
      ) : paragraph ? (
        <ParagraphEditor
          linkHost={editor.linkHost}
          working={editor.working}
          field={field}
          value={editor.previewValue}
          change={change}
          immediate={!!readyRich}
        />
      ) : destination ? (
        <span className={className}>
          {className === "instagram" && <InstagramIcon />}
          <input
            {...plain}
            aria-label="Display text"
            defaultValue={destination.text}
            type="text"
            maxLength={160}
            onChange={(event) =>
              change(
                JSON.stringify({
                  ...destination,
                  text: event.currentTarget.value,
                }),
              )
            }
          />
        </span>
      ) : (
        <Tag className={className} id={id}>
          {Tag === "p" ||
          spec.multiline ||
          (spec.kind === "label" && spec.max > 120) ? (
            <textarea
              {...plain}
              rows={1}
              onChange={(event) => {
                fitDescription(event.currentTarget);
                change(event.currentTarget.value);
              }}
            />
          ) : (
            <input
              {...plain}
              type="text"
              onChange={(event) => change(event.currentTarget.value)}
            />
          )}
        </Tag>
      )}
    </Box>
  );
}
export { extraFields } from "./fields";
export default function Editor({
  store,
  reader,
  view,
  setView,
  say,
  status,
  account,
  onActive,
}: EditorOptions) {
  const { state, session, busy, owner, admin, editing } = reader;
  const linkHost = useRef<HTMLDivElement>(null);
  const update = useWriter(reader, say);
  const [processing, setProcessing] = useState(false);
  const draftState = useDraft();
  const { active, draft, setDraft, finish } = draftState;
  useEffect(() => {
    onActive(active);
    return () => onActive(null);
  }, [active, onActive]);
  const {
    instance,
    selection,
    setSelection,
    selected,
    locked,
    point,
    tap,
    begin,
  } = useSelection(draftState, { state, busy, editing, admin }, say);
  usePublishControls(store, {
    editing,
    linkHost,
    working: setProcessing,
    selected,
    locked: (k) => isLocked(state, k),
    occurrence: instance,
    previewValue: draft,
    point,
    tap,
    admin,
    state,
    active,
    busy,
    begin,
    change: setDraft,
  });
  useEffect(() => {
    if (!selection) return;
    function outside(event: PointerEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest(".site-page") &&
        !event.target.closest("[data-field]")
      )
        setSelection(null);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [selection, setSelection]);
  const controls: EditorControls = {
    ready: session !== undefined,
    owner,
    view,
    field: selected,
    locked: !!selected && isLocked(state, selected),
    policy: state,
    toggleGroup: (scope) => {
      if (admin && selected) void update("lock", selected, scope);
    },
    busy: busy || processing,
    status,

    more: (key) => {
      // A conditional label may already be visible on this page.
      const field = document.querySelector<HTMLElement>(
        `.lab-field[data-field="${key}"]`,
      );
      begin(key, field?.dataset.occurrence ?? "extra");
    },
    dismiss: () => say(""),
    setView: (next) => {
      setSelection(null);
      setView(next);
      say("");
    },
    toggleLock: () => {
      if (selected && admin) void update("lock", selected);
    },
    draft: active
      ? {
          panel: locked(active) ? null : fields[active].rich ? (
            <div className="existing-url" ref={linkHost} />
          ) : instance === "extra" ||
            fields[active].kind === "link" ||
            fields[active].kind === "picture" ? (
            <FieldPanel
              hiddenField={instance === "extra"}
              key={active}
              field={active}
              draft={draft}
              originalValue={state.defaults[active] ?? fields[active].value}
              change={setDraft}
              working={setProcessing}
              busy={busy || processing}
            />
          ) : null,
          length: draft.length,
          max: fields[active].max,
          valid:
            !locked(active) &&
            !processing &&
            (!(
              fields[active].kind === "link" ||
              fields[active].kind === "picture"
            ) ||
              !!compoundValue(active, draft, state.defaults[active])) &&
            !!draft.trim() &&
            draft.length <= fields[active].max,
          cancel: () => {
            finish();
            say("Draft discarded");
          },
          save: async () => {
            if (await update("save", active, undefined, draft)) finish();
          },
        }
      : undefined,
  };
  function exitOnOutsideClick() {
    if (busy || processing) return;
    if (
      draftState.dirty &&
      !window.confirm("Discard unsaved changes and exit Edit Mode?")
    )
      return;
    controls.setView("browse");
  }
  useEditIsolation(editing, active ? exitOnOutsideClick : null);
  return (
    <AccountToolbar
      account={account}
      controls={{
        ...controls,
        tools: <FieldViewer controls={controls} />,
        menu: (close) => <EditorMenu p={controls} close={close} />,
        drafting: !!controls.draft,
        panel: controls.draft?.panel,
        left: <LeftControl p={controls} />,
        save: <SaveControl p={controls} />,
      }}
    />
  );
}

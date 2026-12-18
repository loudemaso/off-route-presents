"use client";

import { useDraft, useSelection } from "./content/interaction";
import { useEditIsolation } from "./content/isolation";
import { MediaContext, usePicture } from "./content/image";
import {
  FieldContext,
  useControls,
  usePageFields,
  usePublishControls,
} from "./content/subscriptions";
import { useWorkspace } from "./content/workspace";
export { useField } from "./content/subscriptions";
import { usePathname } from "next/navigation";
import { FieldPanel } from "./field-panel";
import { Anchor, InstagramIcon, Photo } from "./ui";
import { compoundValue, type LinkValue, type PictureValue } from "./fields";
import dynamic from "next/dynamic";
import { flushSync } from "react-dom";
import AccountToolbar, { Lock, type View } from "./account-toolbar";
import { useEditorAccount } from "./identity";
import { useState, useEffect, useRef, useId, type ReactNode } from "react";
import {
  base,
  fields,
  isLocked,
  content,
  type LockScope,
  type Key,
} from "./fields";
const RichText = dynamic(() => import("./rich-text"), {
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

function PictureBody({ field, value }: { field: Key; value: string }) {
  const { src: source, alt, credit }: PictureValue = JSON.parse(value);
  const src = usePicture(field, source);
  const hero = field === "homepage.hero.logo";
  if (field.endsWith(".logo")) {
    const className = hero ? "hero-logo" : "logo";
    return source.startsWith("media:") || source.startsWith("data:") ? (
      <img className={className} src={src} alt={alt} />
    ) : (
      <Photo
        className={className}
        item={{ image: source, alt, imageWidth: 2048, imageHeight: 1713 }}
        widths={hero ? [320, 640, 960] : [100, 200, 300]}
        sizes={
          hero
            ? "(max-width: 700px) 65vw, 380px"
            : "(max-width: 760px) 80px, 100px"
        }
        eager={hero}
      />
    );
  }
  const image = <img src={src} alt={alt} loading="lazy" decoding="async" />;
  return field === "homepage.founder.photo" ? (
    <>
      {image}
      {credit && <span className="print-credit">{credit}</span>}
    </>
  ) : (
    <figure>
      {image}
      {credit && <figcaption>{credit}</figcaption>}
    </figure>
  );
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
  const warmed = useRef<typeof RichText | null>(null);
  const [readyRich, setReadyRich] = useState<typeof RichText | null>(null);
  const Formatted = readyRich ?? RichText;
  const spec = fields[field];
  const panel =
    spec.kind === "picture" || spec.kind === "link" || spec.kind === "label";
  const saved = content(editor?.state ?? base, field);
  const value = panel && editor?.active === field ? editor.previewValue : saved;
  const link: LinkValue | null =
    spec.kind === "link" ? JSON.parse(value) : null;
  const body =
    spec.kind === "picture" ? (
      <PictureBody field={field} value={value} />
    ) : link ? (
      <Anchor
        href={editor?.editing ? undefined : link.url}
        className={className}
        inert={editor?.editing}
      >
        {className === "instagram" && <InstagramIcon />}
        {link.text}
      </Anchor>
    ) : spec.rich ? (
      <div
        className="formatted"
        inert={editor?.editing}
        id={id}
        dangerouslySetInnerHTML={{ __html: value }}
      />
    ) : (
      <Tag id={id} className={className}>
        {children && value === (editor?.state.defaults[field] ?? spec.value)
          ? children
          : value}
      </Tag>
    );
  if (!editor?.editing) return body;
  const { admin, state, active, busy, begin, change, selected, point, tap } =
    editor;
  const locked = isLocked(state, field);
  const protectedField = locked && !admin;
  const open = active === field && editor.occurrence === instance;
  const plain = {
    "aria-label": field,
    className: "native-copy",
    defaultValue: value,
    maxLength: spec.max,
    ref: centerControl,
  };
  const Box =
    field.startsWith("collective.") && spec.kind === "picture"
      ? "div"
      : Tag === "span" || Tag === "em" || Tag === "strong"
        ? "span"
        : "div";
  return (
    <Box
      className={
        "lab-field" +
        (protectedField ? " protected" : "") +
        (open
          ? " editing"
          : selected === field && editor.occurrence === instance
            ? " pointed"
            : "")
      }
      data-field={field}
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
          aria-disabled={busy || protectedField || !!active}
          tabIndex={active || busy ? undefined : 0}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" && !touch.current)
              point(field, instance);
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
              point(field, instance);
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
            if (spec.rich && !protectedField && !busy && !active) {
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
          {protectedField && (
            <span className="readonly" role="img" aria-label="Locked">
              <Lock locked />
            </span>
          )}
        </Box>
      ) : spec.rich ? (
        <Formatted
          field={field}
          value={value}
          change={change}
          immediate={!!readyRich}
        />
      ) : (
        <Tag id={id}>
          {Tag === "p" ? (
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
export default function Editor({ children }: { children: ReactNode }) {
  const { store, mounted } = usePageFields();
  const account = useEditorAccount();
  const path = usePathname();
  const utility = /^\/(sign-in|reset-password|media-upload)\/?$/.test(path);

  const [processing, setProcessing] = useState(false);
  const [view, setView] = useState<View>("visitor");

  const draftState = useDraft();
  const { active, draft, setDraft, finish } = draftState;
  const [status, say] = useState("");
  // Keep warnings visible until acknowledged, dismiss confirmations quietly.
  useEffect(() => {
    if (
      !/^(Draft discarded|Preview restored|Saved to preview|Editor link copied|[A-Za-z.:]+ (un)?locked)$/.test(
        status,
      )
    )
      return;
    const id = setTimeout(() => say(""), 3500);
    return () => clearTimeout(id);
  }, [status]);
  const { state, session, busy, owner, admin, editing, copyLink, update } =
    useWorkspace(mounted, view, utility, active, setView, say);
  useEditIsolation(editing);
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
    selected,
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
  return (
    <MediaContext.Provider value={session}>
      <FieldContext.Provider value={store}>
        <div
          className={editing ? "site-page lab-edit" : "site-page"}
          onPointerDown={(event) => {
            if (selection && !(event.target as Element).closest("[data-field]"))
              setSelection(null);
          }}
        >
          {children}
        </div>
        <AccountToolbar
          account={account}
          preview={
            utility
              ? undefined
              : {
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

                  more: (key) => begin(key, "extra"),
                  dismiss: () => say(""),
                  setView: (next) => {
                    setSelection(null);
                    setView(next);
                    say("");
                  },
                  toggleLock: () => {
                    if (selected && admin) void update("lock", selected);
                  },
                  copyLink,
                  reset: () => update("reset"),
                  draft: active
                    ? {
                        panel: (
                          <FieldPanel
                            key={active}
                            field={active}
                            draft={draft}
                            originalValue={
                              state.defaults[active] ?? fields[active].value
                            }
                            change={setDraft}
                            working={setProcessing}
                            busy={busy || processing}
                          />
                        ),
                        length: draft.length,
                        max: fields[active].max,
                        valid:
                          !locked(active) &&
                          !processing &&
                          (!(
                            fields[active].kind === "link" ||
                            fields[active].kind === "picture"
                          ) ||
                            !!compoundValue(
                              active,
                              draft,
                              state.defaults[active],
                            )) &&
                          !!draft.trim() &&
                          draft.length <= fields[active].max,
                        cancel: () => {
                          finish();
                          say("Draft discarded");
                        },
                        save: async () => {
                          if (await update("save", active, undefined, draft))
                            finish();
                        },
                      }
                    : undefined,
                }
          }
        />
      </FieldContext.Provider>
    </MediaContext.Provider>
  );
}

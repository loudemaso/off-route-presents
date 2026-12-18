"use client";

import { usePathname } from "next/navigation";
import { FieldPanel } from "./field-panel";
import { Anchor, InstagramIcon, Photo } from "./ui";
import { compoundValue, type LinkValue, type PictureValue } from "./fields";
import dynamic from "next/dynamic";
import { flushSync } from "react-dom";
import AccountToolbar, { Lock, type View } from "./account-toolbar";
import { useEditorAccount } from "./identity";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useId,
  type ReactNode,
} from "react";
import {
  base,
  fields,
  isLocked,
  scopeId,
  content,
  type LockScope,
  type Key,
  type State,
  type Access,
} from "./fields";
const RichText = dynamic(() => import("./rich-text"), {
  ssr: false,
  loading: () => <span>Opening editor…</span>,
});
const storageKey = "off-route-react-refactor-pg-v1";
type Session = Access & { editor?: string; admin: boolean };
async function post(data: object) {
  const r = await fetch("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("Preview unavailable. Reload to reconnect.");
  return { ...(await r.json()), status: r.status };
}
type Controls = {
  editing: boolean;
  selected: Key | null;
  occurrence: string;
  previewValue: string;
  point: (field: Key, instance: string) => void;
  tap: (field: Key, instance: string) => void;
  admin: boolean;
  state: State;
  active: Key | null;
  busy: boolean;
  begin: (field: Key, instance: string) => void;
  change: (value: string) => void;
};
const Context = createContext<Controls | null>(null);

// Keep the paths to Fields and the toolbar live. Suspend their siblings at
// every level, including the layout outside <main>, without remounting them.
function useEditIsolation(editing: boolean) {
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

export function useField(key: Key) {
  const ctx = useContext(Context);
  return {
    editing: !!ctx?.editing,
    value: content(ctx?.state ?? base, key),
  };
}

function PictureBody({ field, value }: { field: Key; value: string }) {
  const { src, alt, credit }: PictureValue = JSON.parse(value);
  const hero = field === "homepage.hero.logo";
  if (field.endsWith(".logo")) {
    const className = hero ? "hero-logo" : "logo";
    return src.startsWith("data:") ? (
      <img className={className} src={src} alt={alt} />
    ) : (
      <Photo
        className={className}
        item={{ image: src, alt, imageWidth: 2048, imageHeight: 1713 }}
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
  const editor = useContext(Context);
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
        {children && value === spec.value ? children : value}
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
  // undefined = connecting, null = fresh profile. Don't create a workspace
  // on a page view. Allocate one on the first write or explicit invitation.
  const [session, setSession] = useState<Session | null>();
  const account = useEditorAccount();
  const path = usePathname();
  const utility = /^\/(sign-in|reset-password|media-upload)\/?$/.test(path);
  const [instance, setInstance] = useState("");
  const [processing, setProcessing] = useState(false);
  const [view, setView] = useState<View>("visitor");
  const [state, setState] = useState<State>(base);
  const [selection, setSelection] = useState<{
    key: Key;
    tapped: boolean;
  } | null>(null);
  const [active, setActive] = useState<Key | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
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
  const started = useRef(false);
  const editing = !utility && view !== "visitor",
    owner = session === null || !!session?.admin,
    admin = view === "admin" && owner;
  useEditIsolation(editing);
  const selected = active ?? selection?.key ?? null;
  const token =
    view === "editor" && session?.admin ? session.editor : session?.token;
  const locked = (key: Key) => isLocked(state, key) && !admin;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function init() {
      const invite = location.hash.match(
        /^#editor=([a-f0-9-]{36})\.([a-f0-9-]{36})$/,
      );
      if (invite) {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ id: invite[1], token: invite[2] }),
        );
        history.replaceState(null, "", location.pathname);
      }
      const guest = sessionStorage.getItem(storageKey);
      const saved = guest || localStorage.getItem(storageKey);
      if (!saved) {
        // Seed fallback paints immediately. A read never allocates a workspace.
        const r = await post({ action: "catalog" });
        if (r.error) throw Error(r.error);
        setState(r.state);
        setSession(null);
        return;
      }
      const access: Access = JSON.parse(saved);
      const r = await post({ ...access, action: "read" });
      if (!guest && r.status === 404) {
        localStorage.removeItem(storageKey);
        setSession(null);
        return;
      }
      if (r.error) throw Error(r.error);
      setSession({ ...access, admin: r.admin, editor: r.editor });
      setState(r.state);
      if (guest && !utility) setView("editor");
    }
    init().catch((e) => say(e.message));
  }, []);
  useEffect(() => {
    if (!session || busy || (active && admin)) return;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const r = await post({
          action: "read",
          id: session.id,
          token,
          knownRevision: state.revision,
        });
        if (r.state)
          setState((old) => (old.revision < r.state.revision ? r.state : old));
      } catch {
        /* A save will surface any connection issue. */
      }
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [session, busy, active, token, admin, state.revision]);
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
  async function workspace(): Promise<Session> {
    if (session) return session;
    if (session === undefined)
      throw Error("Preview unavailable. Reload to reconnect.");
    const r = await post({ action: "create" });
    if (r.error) throw Error(r.error);
    const access = { id: r.id, token: r.token };
    localStorage.setItem(storageKey, JSON.stringify(access));
    const created = { ...access, admin: true, editor: r.editor };
    setSession(created);
    return created;
  }
  async function update(
    action: "lock" | "save" | "reset",
    key?: Key,
    scope?: LockScope,
  ) {
    if (session === undefined || busy) return;
    if (
      action === "reset" &&
      !confirm(
        "Discard all preview edits and reset Field, component and type locks?",
      )
    )
      return;
    const group = scope && key ? scopeId(key, scope) : null;
    setBusy(true);
    say("");
    try {
      if (action === "reset" && !session) {
        say("Preview restored");
        return;
      }
      const access = await workspace();
      const r = await post({
        action,
        id: access.id,
        token: view === "editor" && access.admin ? access.editor : access.token,
        revision: state.revision,
        key,
        ...(action === "lock" && key
          ? { scope, locked: group ? !state.groups[group] : !state.locks[key] }
          : action === "save"
            ? { value: draft }
            : {}),
      });
      if (r.state)
        setState((prev) =>
          r.state.revision >= prev.revision ? r.state : prev,
        );
      if (r.error) {
        say(r.error);
        return;
      }
      if (action === "lock" && key)
        say(
          (group ?? key) +
            ((group ? r.state.groups[group] : r.state.locks[key])
              ? " locked"
              : " unlocked"),
        );
      else {
        setActive(null);
        say(action === "reset" ? "Preview restored" : "Saved to preview");
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  function point(key: Key, occurrence: string) {
    if (!active && !busy) {
      setInstance(occurrence);
      setSelection({ key, tapped: false });
    }
  }
  function tap(key: Key, occurrence: string) {
    if (active || busy) return;
    // Mount and focus inside the second user gesture, including on mobile Safari.
    if (selection?.key === key && selection.tapped && instance === occurrence)
      flushSync(() => begin(key, occurrence));
    else {
      setInstance(occurrence);
      setSelection({ key, tapped: true });
    }
  }
  function begin(k: Key, occurrence: string) {
    if (!editing || active || busy || locked(k)) return;
    say("");
    setSelection(null);
    setInstance(occurrence);
    setActive(k);
    setDraft(content(state, k));
  }
  async function copyLink() {
    if (!owner || view === "editor" || busy) return;
    setBusy(true);
    try {
      const access = await workspace();
      await navigator.clipboard.writeText(
        location.origin +
          location.pathname +
          "#editor=" +
          access.id +
          "." +
          access.editor,
      );
      say("Editor link copied");
    } catch {
      say("Could not copy the link. Use the Editor view here.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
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
      }}
    >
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
                          !!compoundValue(active, draft)) &&
                        !!draft.trim() &&
                        draft.length <= fields[active].max,
                      cancel: () => {
                        setActive(null);
                        say("Draft discarded");
                      },
                      save: () => update("save", active),
                    }
                  : undefined,
              }
        }
      />
    </Context.Provider>
  );
}

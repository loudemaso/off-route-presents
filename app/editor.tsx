"use client";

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
  type ReactNode,
} from "react";
import { base, fields, type Key, type State, type Access } from "./fields";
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
  point: (field: Key) => void;
  tap: (field: Key) => void;
  admin: boolean;
  state: State;
  active: Key | null;
  busy: boolean;
  begin: (field: Key) => void;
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

// Each component opts in only the static copy it owns. The same key is the
// accessible button text, storage key and API permission boundary.
export function Editable({
  field,
  as: Tag = "span",
  id,
}: {
  field: Key;
  as?: "span" | "em" | "p" | "h1" | "h2" | "div";
  id?: string;
}) {
  const editor = useContext(Context);
  const touch = useRef(false);
  const warmed = useRef<typeof RichText | null>(null);
  const [readyRich, setReadyRich] = useState<typeof RichText | null>(null);
  const Formatted = readyRich ?? RichText;
  const spec = fields[field];
  const value = editor?.state.edits[field] ?? spec.value;
  const body = spec.rich ? (
    <div
      className="formatted"
      inert={editor?.editing}
      id={id}
      dangerouslySetInnerHTML={{ __html: value }}
    />
  ) : (
    <Tag id={id}>{value}</Tag>
  );
  if (!editor?.editing) return body;
  const { admin, state, active, busy, begin, change, selected, point, tap } =
    editor;
  const locked = !!state.locks[field];
  const protectedField = locked && !admin;
  const open = active === field;
  const plain = {
    "aria-label": field,
    className: "native-copy",
    defaultValue: value,
    maxLength: spec.max,
    ref: centerControl,
  };
  const Box = Tag === "span" || Tag === "em" ? "span" : "div";
  return (
    <Box
      className={
        "lab-field" +
        (protectedField ? " protected" : "") +
        (open ? " editing" : selected === field ? " pointed" : "")
      }
      data-field={field}
      data-tag={Tag}
    >
      {!open ? (
        <Box
          className="target"
          role="button"
          aria-label={field}
          aria-disabled={busy || protectedField || !!active}
          tabIndex={active || busy ? undefined : 0}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" && !touch.current) point(field);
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
              point(field);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              begin(field);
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
            if (!direct) return begin(field);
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
            tap(field);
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
      !/^(Draft discarded|Preview restored|Saved to preview|Editor link copied|[a-z.]+ (un)?locked)$/.test(
        status,
      )
    )
      return;
    const id = setTimeout(() => say(""), 3500);
    return () => clearTimeout(id);
  }, [status]);
  const started = useRef(false);
  const editing = view !== "visitor",
    owner = session === null || !!session?.admin,
    admin = view === "admin" && owner;
  useEditIsolation(editing);
  const selected = active ?? selection?.key ?? null;
  const token =
    view === "editor" && session?.admin ? session.editor : session?.token;
  const locked = (key: Key) => !!state.locks[key] && !admin;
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
      if (guest) setView("editor");
    }
    init().catch((e) => say(e.message));
  }, []);
  useEffect(() => {
    if (!session || busy || (active && !state.locks[active])) return;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const r = await post({ action: "read", id: session.id, token });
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
  }, [session, busy, active, token, state.locks]);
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
  async function update(action: "lock" | "save" | "reset", key?: Key) {
    if (session === undefined || busy) return;
    if (
      action === "reset" &&
      !confirm("Discard all preview edits and restore the original locks?")
    )
      return;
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
          ? { locked: !state.locks[key] }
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
        say(key + (r.state.locks[key] ? " locked" : " unlocked"));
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
  function point(key: Key) {
    if (!active && !busy) setSelection({ key, tapped: false });
  }
  function tap(key: Key) {
    if (active || busy) return;
    // Mount and focus inside the second user gesture, including on mobile Safari.
    if (selection?.key === key && selection.tapped) flushSync(() => begin(key));
    else setSelection({ key, tapped: true });
  }
  function begin(k: Key) {
    if (!editing || active || busy || locked(k)) return;
    say("");
    setSelection(null);
    setActive(k);
    setDraft(state.edits[k] ?? fields[k].value);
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
      <main
        id="main"
        className={editing ? "lab-edit" : undefined}
        onPointerDown={(event) => {
          if (selection && !(event.target as Element).closest("[data-field]"))
            setSelection(null);
        }}
      >
        {children}
      </main>
      <AccountToolbar
        account={account}
        preview={{
          ready: session !== undefined,
          owner,
          view,
          field: selected,
          locked: !!selected && !!state.locks[selected],
          busy,
          status,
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
                length: draft.length,
                max: fields[active].max,
                valid:
                  !locked(active) &&
                  !!draft.trim() &&
                  draft.length <= fields[active].max,
                cancel: () => {
                  setActive(null);
                  say("Draft discarded");
                },
                save: () => update("save", active),
              }
            : undefined,
        }}
      />
    </Context.Provider>
  );
}

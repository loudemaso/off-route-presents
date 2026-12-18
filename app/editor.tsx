"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { base, fields, type Key, type State, type Access } from "./fields";
const RichText = dynamic(() => import("./rich-text"), {
  ssr: false,
  loading: () => <span>Opening editor…</span>,
});
const storageKey = "off-route-page-copy-v2-" + process.env.LAB_DEPLOY;
type Session = Access & { editor?: string; admin: boolean };
function Lock({ locked }: { locked: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      aria-hidden="true"
    >
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d={locked ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 8 0"} />
      <path d="M12 14v3" />
    </svg>
  );
}
function FieldLock({
  field,
  locked,
  admin,
  busy,
  toggle,
}: {
  field: Key;
  locked: boolean;
  admin: boolean;
  busy: boolean;
  toggle: (field: Key) => void;
}) {
  if (!admin)
    return locked ? (
      <span role="img" aria-label="Locked" title="Read only">
        <Lock locked />
      </span>
    ) : null;
  return (
    <button
      type="button"
      className="lock"
      aria-label={(locked ? "Unlock " : "Lock ") + field}
      title={locked ? "Unlock for editor" : "Lock for editor"}
      aria-pressed={locked}
      disabled={busy}
      onClick={() => toggle(field)}
    >
      <Lock locked={locked} />
    </button>
  );
}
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
  inspect: boolean;
  admin: boolean;
  state: State;
  active: Key | null;
  busy: boolean;
  begin: (field: Key) => void;
  change: (value: string) => void;
  toggle: (field: Key) => void;
};
const Context = createContext<Controls | null>(null);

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
  const spec = fields[field];
  const value = editor?.state.edits[field] ?? spec.value;
  const body = spec.rich ? (
    <div
      className="formatted"
      id={id}
      dangerouslySetInnerHTML={{ __html: value }}
    />
  ) : (
    <Tag id={id}>{value}</Tag>
  );
  if (!editor?.editing) return body;
  const { admin, state, active, busy, begin, change, toggle, inspect } = editor;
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
        (open ? " editing" : "")
      }
      data-field={field}
      data-tag={Tag}
    >
      {inspect && (
        <span className="field-tools">
          <button
            type="button"
            disabled={busy || protectedField || !!active}
            onClick={() => begin(field)}
          >
            {field}
          </button>
          <FieldLock
            field={field}
            locked={locked}
            admin={admin}
            busy={busy || (!!active && !open)}
            toggle={toggle}
          />
        </span>
      )}
      {!open ? (
        <Box
          className="target"
          role={inspect ? undefined : "button"}
          aria-label={inspect ? undefined : field}
          aria-disabled={busy || protectedField || !!active}
          tabIndex={inspect || active || protectedField || busy ? undefined : 0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              begin(field);
            }
          }}
          onClick={(event) => {
            event.preventDefault();
            begin(field);
          }}
        >
          {body}
          {!inspect && protectedField && (
            <span className="readonly" role="img" aria-label="Locked">
              <Lock locked />
            </span>
          )}
        </Box>
      ) : spec.rich ? (
        <RichText field={field} value={value} change={change} />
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
  const [view, setView] = useState<"visitor" | "admin" | "editor">("visitor");
  const [state, setState] = useState<State>(base);
  const [inspect, setInspect] = useState(false);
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
  function begin(k: Key) {
    if (!editing || active || busy || locked(k)) return;
    say("");
    setActive(k);
    setDraft(state.edits[k] ?? fields[k].value);
  }
  async function copyLink() {
    if (!admin || busy) return;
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
        inspect,
        admin,
        state,
        active,
        busy,
        begin,
        change: setDraft,
        toggle: (field) => update("lock", field),
      }}
    >
      <main
        id="main"
        className={
          editing
            ? inspect
              ? "lab-edit inspect"
              : "lab-edit standard"
            : undefined
        }
      >
        {children}
      </main>
      <aside className="lab-bar" aria-label="Preview controls">
        <div className="lab-inner">
          <b>
            Off Route <i>/</i> Preview
          </b>
          {active ? (
            <>
              {!inspect && (
                <span className="field-tools selected">
                  <code>{active}</code>
                  <FieldLock
                    field={active}
                    locked={!!state.locks[active]}
                    admin={admin}
                    busy={busy}
                    toggle={(field) => update("lock", field)}
                  />
                </span>
              )}
              <span>{draft.length + " / " + fields[active].max}</span>
              <button
                disabled={busy}
                onClick={() => {
                  setActive(null);
                  say("Draft discarded");
                }}
              >
                Cancel
              </button>
              <button
                className="commit"
                disabled={
                  busy ||
                  locked(active) ||
                  !draft.trim() ||
                  draft.length > fields[active].max
                }
                onClick={() => update("save", active)}
              >
                {busy ? "Saving…" : "Save preview"}
              </button>
            </>
          ) : session !== undefined ? (
            <>
              {editing && (
                <>
                  <select
                    aria-label="View as"
                    value={view}
                    disabled={busy}
                    onChange={(e) => {
                      setView(e.target.value as typeof view);
                      say("");
                    }}
                  >
                    <option value="visitor">Visitor</option>
                    {owner && <option value="admin">Admin · Lou</option>}
                    <option value="editor">Editor · Brie</option>
                  </select>
                  <button
                    type="button"
                    aria-pressed={inspect}
                    disabled={busy}
                    onClick={() => {
                      say("");
                      setInspect(!inspect);
                    }}
                  >
                    Inspect fields
                  </button>
                </>
              )}
              {admin && (
                <>
                  <button disabled={busy} onClick={copyLink}>
                    Copy editor link
                  </button>
                  <button disabled={busy} onClick={() => update("reset")}>
                    Reset
                  </button>
                </>
              )}
              <button
                className="commit"
                disabled={busy}
                onClick={() => {
                  say("");
                  setInspect(false);
                  setView(editing ? "visitor" : owner ? "admin" : "editor");
                }}
              >
                {editing ? "Done" : "Edit page"}
              </button>
            </>
          ) : (
            !status && <span>Connecting…</span>
          )}
        </div>
        {status && (
          <div role="status" className="lab-status">
            {status}
            <button onClick={() => say("")} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}
      </aside>
    </Context.Provider>
  );
}

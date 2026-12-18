"use client";
import { Logo, Photo as Picture } from "./ui";
import dynamic from "next/dynamic";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  base,
  fieldLabel,
  limit,
  rich,
  type Key,
  type Photo,
  type State,
  type Access,
  type Values,
} from "./fields";
const Inline = dynamic(() => import("./inline"), {
  ssr: false,
  loading: () => <span>Opening editor…</span>,
});
const storageKey = "off-route-lab-" + process.env.LAB_DEPLOY;
type Session = Access & { editor?: string; admin: boolean };
type Props = {
  initial?: Values;
  photos?: Photo[];
  children: ReactNode;
};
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
function photo(url: string, width: number) {
  if (!url.startsWith("https://off-route-presents.netlify.app/content-images/"))
    return url;
  return (
    "https://off-route-presents.netlify.app/.netlify/images?url=" +
    encodeURIComponent(new URL(url).pathname) +
    "&w=" +
    width +
    "&fm=webp&q=82"
  );
}
type Tag = "div" | "h1" | "h2" | "p" | "span";
type Tools = {
  editing: boolean;
  values: Values;
  field: (k: Key, tag?: Tag, id?: string, original?: string) => ReactNode;
  hero: ReactNode;
};
const Context = createContext<Tools | null>(null);
export function Field({
  name,
  as = "h1",
  id,
  original = "",
}: {
  name: Key;
  as?: Tag;
  id?: string;
  original?: string;
}) {
  return useContext(Context)!.field(name, as, id, original);
}
export function Text({ name, original }: { name: Key; original: string }) {
  return useContext(Context)?.values[name] ?? original;
}
export function Hero() {
  return useContext(Context)!.hero;
}
export default function Editor({ initial = {}, photos = [], children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState<"visitor" | "admin" | "editor">("visitor");
  const [state, setState] = useState<State>(base);
  const [active, setActive] = useState<Key | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, say] = useState("");
  const started = useRef(false);
  const editing = view !== "visitor",
    admin = view === "admin" && session?.admin;
  const values = { ...initial, ...state.edits };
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
      let access = saved ? JSON.parse(saved) : null;
      let r = access ? await post({ ...access, action: "read" }) : null;
      if (!r || (!guest && r.status === 404)) {
        r = await post({ action: "create" });
        if (r.error) throw Error(r.error);
        access = { id: r.id, token: r.token };
        localStorage.setItem(storageKey, JSON.stringify(access));
      }
      if (r.error) throw Error(r.error);
      setSession({ ...access, admin: r.admin, editor: r.editor });
      setState(r.state);
      if (guest) setView("editor");
    }
    init().catch((e) => say(e.message));
  }, []);
  useEffect(() => {
    if (!session || busy || active) return;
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
  }, [session, busy, active, token]);
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
  async function update(action: "lock" | "save" | "reset", key?: Key) {
    if (!session || busy) return;
    if (
      action === "reset" &&
      !confirm("Discard all preview edits and restore the original locks?")
    )
      return;
    setBusy(true);
    say("");
    try {
      const r = await post({
        action,
        id: session.id,
        token,
        revision: state.revision,
        key,
        ...(action === "lock" && key
          ? { locked: !state.locks[key] }
          : action === "save"
            ? { value: draft }
            : {}),
      });
      if (r.state) setState(r.state);
      if (r.error) {
        say(r.error);
        return;
      }
      if (action === "lock" && key)
        say(fieldLabel(key) + (r.state.locks[key] ? " locked" : " unlocked"));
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
  function begin(k: Key, original = "") {
    if (!editing || active || busy || locked(k)) return;
    say("");
    setActive(k);
    setDraft(values[k] ?? original);
  }
  function label(k: Key, original = "") {
    if (!editing) return null;
    const isLocked = !!state.locks[k];
    return (
      <div className="field-tools">
        <button
          disabled={busy || locked(k) || !!active}
          onClick={() => begin(k, original)}
        >
          {fieldLabel(k)}
        </button>
        {admin ? (
          <button
            className="lock"
            aria-label={(isLocked ? "Unlock " : "Lock ") + fieldLabel(k)}
            title={isLocked ? "Unlock for editor" : "Lock for editor"}
            disabled={busy || !!active}
            onClick={() => update("lock", k)}
          >
            <Lock locked={isLocked} />
          </button>
        ) : (
          isLocked && (
            <span title="Read only" aria-label="Locked">
              <Lock locked />
            </span>
          )
        )}
      </div>
    );
  }
  function field(
    k: Key,
    Tag: Tag = "div",
    id?: string,
    original = "",
  ): ReactNode {
    const open = active === k;
    const body = rich(k) ? (
      <div
        className="formatted"
        dangerouslySetInnerHTML={{ __html: values[k] ?? original }}
      />
    ) : (
      <Tag id={id}>{values[k] ?? original}</Tag>
    );
    if (!editing) return body;
    return (
      <div
        className={
          "lab-field " +
          "field-" +
          k.split(":")[0] +
          (locked(k) ? " protected" : "") +
          (open ? " editing" : "")
        }
        data-field={k}
      >
        {label(k, original)}
        {open ? (
          <Inline
            key={k}
            value={values[k] ?? original}
            formatted={rich(k)}
            change={setDraft}
          />
        ) : (
          <div className="target" onClick={() => begin(k, original)}>
            {body}
          </div>
        )}
      </div>
    );
  }
  const banner = active === "banner" ? draft : values.banner || "";
  const photoURL = photos.some((p) => p.url === banner)
    ? banner
    : initial.banner || "";
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        location.origin +
          location.pathname +
          "#editor=" +
          session!.id +
          "." +
          session!.editor,
      );
      say("Editor link copied");
    } catch {
      say("Clipboard unavailable. Use the Editor view here.");
    }
  }
  const hero = initial.banner ? (
    <section className="hero">
      <Picture
        className="crowd"
        item={{
          image: photoURL,
          alt:
            photos.find((p) => p.url === photoURL)?.alt ||
            "A crowd under amber lights at an outdoor electronic show",
        }}
        eager
        widths={[768, 1280, 1920]}
        sizes="(max-width: 700px) 180vw, 100vw"
      />
      <div className="wash" />
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <Logo hero />
          {editing && <div className="banner-tool">{label("banner")}</div>}
          {active === "banner" && (
            <div className="photo-list">
              {photos.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  aria-pressed={p.url === draft}
                  onClick={() => setDraft(p.url)}
                >
                  <img src={photo(p.url, 200)} alt={p.alt} />
                </button>
              ))}
            </div>
          )}
          {editing ? (
            <div className="lab-headline">
              {field("tagline", "span")}
              {field("accent", "span")}
            </div>
          ) : (
            <h1>
              {values.tagline} <em>{values.accent}</em>
            </h1>
          )}
          {field("sub", "p")}
        </div>
      </div>
    </section>
  ) : null;
  return (
    <Context.Provider value={{ editing, values, field, hero }}>
      <main id="main" className={editing ? "lab-edit" : undefined}>
        {children}
      </main>
      <aside className="lab-bar" aria-label="Preview controls">
        <div className="lab-inner">
          <b>
            Off Route <i>/</i> Preview
          </b>
          {active ? (
            <>
              <span>
                {fieldLabel(active)}{" "}
                {active !== "banner" && draft.length + " / " + limit(active)}
              </span>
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
                  draft.length > limit(active)
                }
                onClick={() => update("save", active)}
              >
                {busy ? "Saving…" : "Save preview"}
              </button>
            </>
          ) : session ? (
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
                {session.admin && <option value="admin">Admin · Lou</option>}
                <option value="editor">Editor · Brie</option>
              </select>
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
                  setView(
                    editing ? "visitor" : session.admin ? "admin" : "editor",
                  );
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

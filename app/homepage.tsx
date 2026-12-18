"use client";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  base,
  labels,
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
  initial: Values;
  photos: Photo[];
  sections: Record<string, string>;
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
export default function Homepage({ initial, photos, sections }: Props) {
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
        say(labels[key] + (r.state.locks[key] ? " locked" : " unlocked"));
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
    setDraft(values[k]);
  }
  function label(k: Key) {
    if (!editing) return null;
    const isLocked = !!state.locks[k];
    return (
      <div className="field-tools">
        <button
          disabled={busy || locked(k) || !!active}
          onClick={() => begin(k)}
        >
          {labels[k]}
        </button>
        {admin ? (
          <button
            className="lock"
            aria-label={(isLocked ? "Unlock " : "Lock ") + labels[k]}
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
    Tag: "div" | "h2" | "p" | "span" = "div",
    id?: string,
  ): ReactNode {
    const open = active === k;
    const body = rich(k) ? (
      <div
        className="formatted"
        dangerouslySetInnerHTML={{ __html: values[k] }}
      />
    ) : (
      <Tag id={id}>{values[k]}</Tag>
    );
    if (!editing) return body;
    return (
      <div
        className={
          "lab-field " +
          k +
          (locked(k) ? " protected" : "") +
          (open ? " editing" : "")
        }
        data-field={k}
      >
        {label(k)}
        {open ? (
          <Inline
            key={k}
            value={values[k]}
            formatted={rich(k)}
            change={setDraft}
          />
        ) : (
          <div className="target" onClick={() => begin(k)}>
            {body}
          </div>
        )}
      </div>
    );
  }
  const banner = active === "banner" ? draft : values.banner;
  const photoURL = photos.some((p) => p.url === banner)
    ? banner
    : initial.banner;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/#editor=" + session!.id + "." + session!.editor,
      );
      say("Editor link copied");
    } catch {
      say("Clipboard unavailable. Use the Editor view here.");
    }
  }
  return (
    <>
      <main id="main" className={editing ? "lab-edit" : ""}>
        <section className="hero">
          <img
            className="crowd"
            src={photo(photoURL, 1600)}
            alt={photos.find((p) => p.url === photoURL)?.alt || "Concert crowd"}
            fetchPriority="high"
          />
          <div className="wash" />
          <div className="wrap hero-inner">
            <div className="hero-copy">
              <img
                className="hero-logo"
                src="/Resources/Brand/off-route-white-wordmark.png"
                alt="Off Route Presents"
                width="2048"
                height="1713"
              />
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
        <section className="paper" aria-label="About Off Route">
          <div className="wrap brand-story">
            {field("heading", "h2", "about-title")}
            {field("about")}
          </div>
        </section>
        <div
          style={{ display: "contents" }}
          dangerouslySetInnerHTML={{ __html: sections.shows }}
        />
        <section className="paper newsletter">
          <div className="wrap newsletter-inner">
            <div>
              {field("signup", "h2")}
              {field("news", "p")}
            </div>
            <div className="newsletter-form">
              <div className="newsletter-fields">
                <label htmlFor="email">Email address</label>
                <div className="newsletter-controls">
                  <input
                    type="email"
                    id="email"
                    placeholder="Disabled in preview"
                    disabled
                  />
                  <button className="button" disabled>
                    Sign up
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
        <div
          style={{ display: "contents" }}
          dangerouslySetInnerHTML={{ __html: sections.features }}
        />
        <section className="founder wrap">
          {field("founder", "h2", "founder-title")}
          <figure
            className="instant-print"
            dangerouslySetInnerHTML={{ __html: sections.portrait }}
          />
          {field("bio")}
        </section>
        <section className="paper block collective">
          <div className="wrap">
            {field("collective", "h2", "collective-title")}
            {field("intro")}
            <div
              className="collaborators"
              dangerouslySetInnerHTML={{ __html: sections.people }}
            />
          </div>
        </section>
      </main>
      <aside className="lab-bar" aria-label="Preview controls">
        <div className="lab-inner">
          <b>
            Off Route <i>/</i> Preview
          </b>
          {active ? (
            <>
              <span>
                {labels[active]}{" "}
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
    </>
  );
}

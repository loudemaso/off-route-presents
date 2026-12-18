"use client";

import { useEffect, useRef, useState, useId } from "react";
import { usePathname } from "next/navigation";
import {
  fields,
  components,
  scopeId,
  isLocked,
  parentLocked,
  type LockScope,
  type State,
  type Key,
} from "./fields";
import "./account-toolbar.css";

export type WebsiteAccount = {
  name: string;
  logout: () => void;
  busy: boolean;
  status: string;
  dismiss: () => void;
};
export type View = "visitor" | "admin" | "editor";
type Preview = {
  ready: boolean;
  owner: boolean;
  view: View;
  field: Key | null;
  locked: boolean;
  busy: boolean;
  status: string;
  setView: (view: View) => void;
  dismiss: () => void;
  toggleLock: () => void;
  copyLink: () => void;
  reset: () => void;
  more: (key: Key) => void;
  policy: State;
  toggleGroup: (scope: LockScope) => void;
  draft?: {
    panel: React.ReactNode;
    length: number;
    max: number;
    valid: boolean;
    save: () => void;
    cancel: () => void;
  };
};

const paths = {
  home: "M3 10 12 2.8 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  edit: "m15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z",
  share:
    "M9 15 20 4M9 15l-6-4a1 1 0 0 1 .2-1.8l17-6a.65.65 0 0 1 .8.8l-6 17a1 1 0 0 1-1.8.2Z",
  check: "m4 12 5 5L20 6",
  close: "m6 6 12 12M6 18 18 6",
  down: "m6 9 6 6 6-6",
  reset: "M3 4v6h6M4 9a8.5 8.5 0 1 1 0 7",
  logout: "M10 4H4v16h6m5-13 5 5-5 5m-7-5h12",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Lock({ locked }: { locked: boolean }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      aria-hidden="true"
    >
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d={locked ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 8 0"} />
    </svg>
  );
}

// The key opens the complete permission hierarchy. Direct Field locks
// remain a single click, and inherited denials are never silently removed.
function Permissions({
  p,
  field,
  close,
}: {
  p: Preview;
  field: Key;
  close: () => void;
}) {
  const spec = fields[field];
  const count = components.filter((c) => c.type === spec.type).length;
  return (
    <div
      className="account-panel permission-panel"
      role="group"
      aria-label="Editor permissions"
    >
      <strong>Editor permissions</strong>
      <small>Any lock makes this Field read-only for editors.</small>
      {(["field", "instance", "type"] as const).map((scope) => {
        const locked =
          scope === "field"
            ? !!p.policy.locks[field]
            : !!p.policy.groups[scopeId(field, scope)];
        const label =
          scope === "field"
            ? "Field"
            : scope === "instance"
              ? "Component"
              : "Type";
        const name = scope === "field" ? spec.property : spec[scope];
        return (
          <button
            key={scope}
            type="button"
            disabled={p.busy}
            aria-label={(locked ? "Unlock " : "Lock ") + scope + " " + name}
            aria-pressed={locked}
            onClick={() => {
              if (scope === "field") p.toggleLock();
              else p.toggleGroup(scope);
            }}
          >
            <Lock locked={locked} />
            <span>
              {label}
              <b>
                {name}
                {scope === "type" ? " (" + count + ")" : ""}
              </b>
            </span>
            <span>{locked ? "Locked" : "Open"}</span>
          </button>
        );
      })}
      <button type="button" onClick={close}>
        Close permissions
      </button>
    </div>
  );
}
function FieldViewer({ preview: p }: { preview: Preview }) {
  const admin = p.owner && p.view === "admin";
  const [panel, setPanel] = useState<Key | null>(null);
  const slot = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const canManage = !!p.field && admin && !p.draft;
  const open = canManage && panel === p.field;
  const readout = p.field ? (
    <code>
      {p.field.split(".").map((part, index) => (
        <span key={index}>
          {index > 0 && (
            <>
              .<wbr />
            </>
          )}
          {part}
        </span>
      ))}
    </code>
  ) : null;
  const inherited = !!p.field && parentLocked(p.policy, p.field);
  function close() {
    setPanel(null);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) {
      setPanel(null);
      return;
    }
    function outside(e: Event) {
      if (!slot.current?.contains(e.target as Node)) setPanel(null);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="field-slot" ref={slot}>
      <div className="field-readout" aria-live="polite" aria-atomic="true">
        {p.field ? (
          canManage ? (
            <button
              ref={trigger}
              className="policy-trigger"
              type="button"
              title="Editor permissions"
              aria-label={"Permissions for " + p.field}
              aria-expanded={open}
              onClick={() => setPanel(open ? null : p.field)}
            >
              {readout}
              <Icon name="down" />
            </button>
          ) : (
            readout
          )
        ) : (
          <span>Select a field</span>
        )}
        {p.draft &&
          p.field &&
          !["picture", "link"].includes(fields[p.field].kind) && (
            <small>
              {p.draft.length} / {p.draft.max}
            </small>
          )}
      </div>
      {open && p.field && <Permissions p={p} field={p.field} close={close} />}
      {p.field && (
        <span className="field-tools">
          {admin ? (
            <button
              type="button"
              className="lock"
              aria-label={
                inherited
                  ? "Locked by component policy"
                  : (p.locked ? "Unlock " : "Lock ") + p.field
              }
              title={
                inherited
                  ? "Manage component permissions"
                  : p.locked
                    ? "Unlock for editor"
                    : "Lock for editor"
              }
              aria-pressed={p.locked}
              disabled={p.busy || (inherited && !!p.draft)}
              onClick={inherited ? () => setPanel(p.field) : p.toggleLock}
            >
              <Lock locked={p.locked} />
            </button>
          ) : (
            p.locked && (
              <span role="img" aria-label="Locked">
                <Lock locked />
              </span>
            )
          )}
        </span>
      )}
    </div>
  );
}

function Profile({
  account,
  preview: p,
}: {
  account: WebsiteAccount | null;
  preview?: Preview;
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const editor = p && (!p.owner || p.view === "editor");
  const role = editor ? "Editor" : "Admin";
  const name = account?.name || (editor ? "Brie" : "Lou");
  const photo = editor ? "brie-founder-portrait.jpg" : "lou-demaso.webp";
  function close() {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!host.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="toolbar-profile" ref={host}>
      <button
        ref={button}
        type="button"
        aria-label={"Account: " + name}
        title={name}
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {account ? (
          <span className="toolbar-initial">
            {name.trim().slice(0, 1).toUpperCase()}
          </span>
        ) : (
          <img
            src={"/Resources/Brand/" + photo}
            alt=""
            width="32"
            height="32"
          />
        )}
        <span className="profile-name">{name}</span>
        <Icon name="down" />
      </button>
      {open && (
        <div
          className="account-panel"
          id={id}
          role="group"
          aria-label="Account controls"
        >
          <strong>{name}</strong>
          <small>{account ? "Signed in" : role + " preview"}</small>
          {p && (
            <>
              <label>
                View as
                <select
                  aria-label="View as"
                  value={p.view}
                  disabled={p.busy}
                  onChange={(e) => {
                    p.setView(e.target.value as View);
                    close();
                  }}
                >
                  <option value="visitor">Visitor</option>
                  {p.owner && <option value="admin">Admin · Lou</option>}
                  <option value="editor">Editor · Brie</option>
                </select>
              </label>
              {p.view !== "visitor" && (
                <label>
                  More fields
                  <select
                    aria-label="More fields"
                    value=""
                    disabled={p.busy}
                    onChange={(e) => {
                      const k = e.target.value as Key;
                      if (!k) return;
                      close();
                      p.more(k);
                    }}
                  >
                    <option value="">Choose…</option>
                    {(Object.keys(fields) as Key[])
                      .filter(
                        (k) =>
                          k.startsWith("gallery.viewer.") ||
                          k.endsWith(".empty") ||
                          k.endsWith(".success") ||
                          k === "artists.roster.contact" ||
                          k.startsWith("error.") ||
                          k.startsWith("missing.") ||
                          k.startsWith("receipt."),
                      )
                      .map((k) => (
                        <option
                          key={k}
                          value={k}
                          disabled={p.view !== "admin" && isLocked(p.policy, k)}
                        >
                          {k}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {p.owner && p.view === "admin" && (
                <>
                  <button
                    type="button"
                    disabled={p.busy}
                    onClick={() => {
                      close();
                      p.copyLink();
                    }}
                  >
                    <Icon name="share" />
                    Copy editor link
                  </button>
                  <button
                    type="button"
                    disabled={p.busy}
                    onClick={() => {
                      close();
                      p.reset();
                    }}
                  >
                    <Icon name="reset" />
                    Reset preview
                  </button>
                </>
              )}
            </>
          )}
          {account && (
            <>
              <a href="/media-upload/">
                <Icon name="upload" />
                Media upload
              </a>
              <button
                type="button"
                disabled={account.busy}
                onClick={() => {
                  close();
                  account.logout();
                }}
              >
                <Icon name="logout" />
                Log out
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Identity controls can stand alone on routes without an editable page.
// Only the preview controller supplies Field editing and workspace capabilities.
export default function AccountToolbar({
  account,
  preview: p,
}: {
  account: WebsiteAccount | null;
  preview?: Preview;
}) {
  const bar = useRef<HTMLElement>(null);
  const home = usePathname() === "/";
  const editing = p && p.view !== "visitor";
  const draft = p?.draft;
  const status = account?.status || p?.status;
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !draft) return;
    const el = bar.current!;
    const reposition = () => {
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      el.style.setProperty("--keyboard", inset + "px");
    };
    reposition();
    viewport.addEventListener("resize", reposition);
    viewport.addEventListener("scroll", reposition);
    return () => {
      viewport.removeEventListener("resize", reposition);
      viewport.removeEventListener("scroll", reposition);
      el.style.removeProperty("--keyboard");
    };
  }, [!!draft]);
  if (!p && !account) return null;
  return (
    <aside
      className="lab-bar"
      ref={bar}
      aria-label="Account toolbar"
      data-editing={editing || undefined}
    >
      {draft?.panel}
      <div className="lab-inner">
        {p && !p.ready ? (
          <span className="connecting">
            {status ? "Preview unavailable" : "Connecting…"}
          </span>
        ) : (
          <>
            {draft ? (
              <button
                type="button"
                aria-label="Cancel"
                title="Cancel"
                disabled={p.busy}
                onClick={draft.cancel}
              >
                <Icon name="close" />
              </button>
            ) : editing ? (
              <button
                type="button"
                aria-label="Done"
                title="Finish editing"
                className="active-tool"
                disabled={p.busy}
                onClick={() => p.setView("visitor")}
              >
                <Icon name="check" />
                <span>Done</span>
              </button>
            ) : (
              <>
                <a
                  href="/"
                  aria-label="Home"
                  title="Home"
                  className="toolbar-home"
                  aria-current={home ? "page" : undefined}
                >
                  <Icon name="home" />
                </a>
                {p && (
                  <button
                    type="button"
                    aria-label="Edit"
                    title="Edit page"
                    disabled={p.busy}
                    onClick={() => p.setView(p.owner ? "admin" : "editor")}
                  >
                    <Icon name="edit" />
                    Edit
                  </button>
                )}
                {p?.owner && (
                  <button
                    aria-label="Copy editor link"
                    title="Copy editor link"
                    type="button"
                    disabled={p.busy}
                    onClick={p.copyLink}
                  >
                    <Icon name="share" />
                  </button>
                )}
              </>
            )}
            {editing && <FieldViewer preview={p} />}
            {draft ? (
              <button
                type="button"
                className="save-tool"
                disabled={p.busy || !draft.valid}
                title="Save preview"
                aria-label="Save preview"
                onClick={draft.save}
              >
                <Icon name="check" />
                <span>{p.busy ? "Saving…" : "Save"}</span>
              </button>
            ) : (
              <Profile preview={p} account={account} />
            )}
          </>
        )}
      </div>
      {status && (
        <div role="status" className="lab-status">
          {status}
          <button
            type="button"
            onClick={account?.status ? account.dismiss : p?.dismiss}
            aria-label="Dismiss"
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </aside>
  );
}

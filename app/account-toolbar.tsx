"use client";

import { useEffect, useRef, useState, useId } from "react";
import { usePathname } from "next/navigation";

import { profiles } from "./preview-config";
import "./account-toolbar.css";

export type WebsiteAccount = {
  name: string;
  logout: () => void;
  busy: boolean;
  status: string;
  dismiss: () => void;
};
export type View = "visitor" | "admin" | "editor";
export type ToolbarControls = {
  ready: boolean;
  owner: boolean;
  view: View;
  busy: boolean;
  status: string;
  setView: (view: View) => void;
  dismiss: () => void;
  copyLink: () => void;
  menu?: (close: () => void) => React.ReactNode;
  left?: React.ReactNode;
  tools?: React.ReactNode;
  save?: React.ReactNode;
  panel?: React.ReactNode;
  drafting?: boolean;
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
export function Icon({ name }: { name: keyof typeof paths }) {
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

function Profile({
  account,
  preview: p,
}: {
  account: WebsiteAccount | null;
  preview?: ToolbarControls;
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const editor = p && (!p.owner || p.view === "editor");
  const role = editor ? "Editor" : "Admin";
  const profile = profiles[editor ? "editor" : "admin"];
  const name = account?.name || profile.name;
  const photo = profile.photo;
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
                  {p.owner && (
                    <option value="admin">Admin · {profiles.admin.name}</option>
                  )}
                  <option value="editor">
                    Editor · {profiles.editor.name}
                  </option>
                </select>
              </label>
              {p.menu?.(close)}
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
  preview?: ToolbarControls;
}) {
  const bar = useRef<HTMLElement>(null);
  const home = usePathname() === "/";
  const editing = p && p.view !== "visitor";
  const draft = p?.drafting;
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
      const input = document.activeElement;
      if (
        input instanceof HTMLElement &&
        input.matches(".lab-field .native-copy")
      ) {
        const box = input.getBoundingClientRect();
        const bottom = el.getBoundingClientRect().top - 12;
        if (box.bottom > bottom && box.top > viewport!.offsetTop + 12)
          window.scrollBy({
            top: Math.min(
              box.bottom - bottom,
              box.top - viewport!.offsetTop - 12,
            ),
            behavior: "instant",
          });
      }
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
      {p?.panel}
      <div className="lab-inner">
        {p && !p.ready ? (
          <span className="connecting">
            {status ? "Preview unavailable" : "Connecting…"}
          </span>
        ) : (
          <>
            {editing ? (
              p.left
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
            {editing && p.tools}
            {draft ? p.save : <Profile preview={p} account={account} />}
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

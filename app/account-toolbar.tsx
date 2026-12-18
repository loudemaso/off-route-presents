"use client";

import { useEffect, useRef, useState, useId } from "react";

import { profiles } from "./preview-config";
import "./account-toolbar.css";

export type WebsiteAccount = {
  name: string;
  simulated?: boolean;
  upload?: boolean;
  role?: "admin" | "editor" | null;
  logout: () => void;
  busy: boolean;
  status: string;
  dismiss: () => void;
};
export type View = "browse" | "admin" | "editor";
export type ToolbarControls = {
  ready: boolean;
  owner: boolean;
  view: View;
  busy: boolean;
  status: string;
  setView: (view: View) => void;
  dismiss: () => void;
  menu?: (close: () => void) => React.ReactNode;
  left?: React.ReactNode;
  tools?: React.ReactNode;
  save?: React.ReactNode;
  panel?: React.ReactNode;
  drafting?: boolean;
};
const paths = {
  edit: "m15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z",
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
  account: WebsiteAccount;
  preview?: ToolbarControls;
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const editor = p?.view === "editor";
  const role = editor ? "Editor" : "Admin";
  const profile = profiles[editor ? "editor" : "admin"];
  const name = account.simulated ? profile.name : account.name;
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
        {!account.simulated ? (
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
          <small>{account.simulated ? role + " preview" : "Signed in"}</small>
          {account.simulated && p?.owner && p.view !== "browse" && (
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
                <option value="admin">Admin · {profiles.admin.name}</option>
                <option value="editor">Editor · {profiles.editor.name}</option>
              </select>
            </label>
          )}
          {p?.menu?.(close)}
          <button
            type="button"
            disabled={account.busy || p?.busy}
            onClick={() => {
              close();
              account.logout();
            }}
          >
            <Icon name="logout" />
            Log out
          </button>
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
  const editing = p && p.view !== "browse";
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
  if (!account || (!account.simulated && !account.upload)) return null;
  return (
    <aside
      className="lab-bar"
      ref={bar}
      aria-label="Account toolbar"
      data-editing={editing || undefined}
    >
      {p?.panel}
      <div className="lab-inner">
        {editing ? (
          p.left
        ) : (
          <>
            {p && (
              <button
                type="button"
                aria-label="Edit"
                title="Edit page"
                disabled={!p.ready || p.busy}
                onClick={() => p.setView(p.owner ? "admin" : "editor")}
              >
                <Icon name="edit" />
                Edit
              </button>
            )}
            <a
              href="/media-upload/"
              className="toolbar-upload"
              aria-label="Media Upload"
            >
              <Icon name="upload" />
              <span>Media Upload</span>
            </a>
          </>
        )}
        {editing && p.tools}
        {draft ? p.save : <Profile preview={p} account={account} />}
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

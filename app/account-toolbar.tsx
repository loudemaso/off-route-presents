"use client";

import { useEffect, useRef, useState, useId } from "react";

import "./account-toolbar.css";

export type WebsiteAccount = {
  name: string;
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
  logout: "M10 4H4v16h6m5-13 5 5-5 5m-7-5h12",
  picture:
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 5-6 4 5M12 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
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
  controls: p,
}: {
  account: WebsiteAccount;
  controls?: ToolbarControls;
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { name } = account;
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
        title="Account menu"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="toolbar-initial">
          {name.trim().slice(0, 1).toUpperCase()}
        </span>
      </button>
      {open && (
        <div
          className="account-panel"
          id={id}
          role="group"
          aria-label="Account controls"
        >
          <strong>{name}</strong>
          <small>Signed in</small>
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
// Only the editor supplies Field editing and workspace capabilities.
export default function AccountToolbar({
  account,
  controls: p,
}: {
  account: WebsiteAccount | null;
  controls?: ToolbarControls;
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
        !(input instanceof HTMLElement) ||
        !input.closest(".lab-field.editing")
      )
        return;
      const selection = window.getSelection();
      if (
        !selection?.isCollapsed ||
        !selection.rangeCount ||
        !input.contains(selection.anchorNode)
      )
        return;
      const caret = selection.getRangeAt(0).getBoundingClientRect();
      const box = caret.height ? caret : input.getBoundingClientRect();
      const top = viewport!.offsetTop + 12;
      const bottom =
        Math.min(
          el.getBoundingClientRect().top,
          viewport!.offsetTop + viewport!.height,
        ) - 12;
      const delta =
        box.top < top ? box.top - top : Math.max(0, box.bottom - bottom);
      if (delta) window.scrollBy({ top: delta, behavior: "instant" });
    };
    const resize = new ResizeObserver(reposition);
    resize.observe(el);
    document.addEventListener("input", reposition);
    document.addEventListener("focusin", reposition);
    reposition();
    viewport.addEventListener("resize", reposition);
    viewport.addEventListener("scroll", reposition);
    return () => {
      resize.disconnect();
      document.removeEventListener("input", reposition);
      document.removeEventListener("focusin", reposition);
      viewport.removeEventListener("resize", reposition);
      viewport.removeEventListener("scroll", reposition);
      el.style.removeProperty("--keyboard");
    };
  }, [!!draft]);
  if (!account || !account.upload) return null;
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
              title="Media Upload"
            >
              <Icon name="picture" />
            </a>
          </>
        )}
        {editing && p.tools}
        {draft ? p.save : <Profile controls={p} account={account} />}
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

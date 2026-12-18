"use client";
import { useState, useEffect, useLayoutEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { usePageFields, FieldContext } from "./content/subscriptions";
import { MediaContext } from "./content/image";
import { EditingRenderer } from "./field-slot";
import { useWorkspace } from "./content/workspace";
import { useEditorAccount } from "./identity";
import AccountToolbar, {
  type View,
  type WebsiteAccount,
} from "./account-toolbar";
import type { Key } from "./fields";
import { isUtility } from "./preview-config";

type Tools = typeof import("./editor");
const empty: Key[] = [];
const noop = () => {};
export type EditorOptions = {
  store: ReturnType<typeof usePageFields>["store"];
  reader: ReturnType<typeof useWorkspace>;
  account: WebsiteAccount | null;
  status: string;
  say: (s: string) => void;
  view: View;
  setView: (v: View) => void;
  onActive: (k: Key | null) => void;
};
export default function SiteFrame({ children }: { children: ReactNode }) {
  const account = useEditorAccount();
  const { store, mounted } = usePageFields();
  const utility = isUtility(usePathname());
  const [view, setView] = useState<View>("visitor");
  const [tools, load] = useState<Tools>();
  const [loading, pending] = useState(false);
  const [active, onActive] = useState<Key | null>(null);
  const [status, say] = useState("");
  async function enter(next: View) {
    if (next === "visitor" || tools) {
      setView(next);
      return;
    }
    pending(true);
    try {
      const mod = await import("./editor");
      load(mod);
      setView(next);
    } catch {
      say("Could not load the editor. Try again.");
    } finally {
      pending(false);
    }
  }
  const reader = useWorkspace(
    mounted,
    tools?.extraFields ?? empty,
    view,
    utility,
    active,
    enter,
    say,
  );
  const { session, state, owner, editing, busy, copyLink } = reader;
  useLayoutEffect(() => {
    if (!editing)
      store.update({
        state,
        editing: false,
        admin: false,
        active: null,
        busy: false,
        occurrence: "",
        previewValue: "",
        selected: null,
        point: noop,
        tap: noop,
        change: noop,
        begin: noop,
      });
  }, [state, store, editing]);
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
  const Controller = tools?.default;
  return (
    <MediaContext.Provider value={session}>
      <FieldContext.Provider value={store}>
        <EditingRenderer.Provider
          value={editing && tools ? tools.Editable : null}
        >
          <div className={editing ? "site-page lab-edit" : "site-page"}>
            {children}
          </div>
        </EditingRenderer.Provider>
        {editing && Controller ? (
          <Controller
            {...{ store, reader, account, view, status, say, onActive }}
            setView={enter}
          />
        ) : (
          <AccountToolbar
            account={account}
            preview={
              utility
                ? undefined
                : {
                    ready: session !== undefined,
                    owner,
                    view: "visitor",
                    busy: busy || loading,
                    status: loading ? "Opening editor…" : status,
                    setView: enter,
                    dismiss: () => say(""),
                    copyLink,
                  }
            }
          />
        )}
      </FieldContext.Provider>
    </MediaContext.Provider>
  );
}

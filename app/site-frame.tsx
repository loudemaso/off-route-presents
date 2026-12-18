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
  // Drop private subscriptions, the workspace snapshot and editing state together on logout.
  return (
    <Page key={account?.simulated ? "preview" : "public"} account={account}>
      {children}
    </Page>
  );
}
function Page({
  children,
  account,
}: {
  children: ReactNode;
  account: WebsiteAccount | null;
}) {
  const preview = !!account?.simulated;
  const { store, mounted } = usePageFields();
  const utility = isUtility(usePathname());
  const [view, setView] = useState<View>("browse");
  const [tools, load] = useState<Tools>();
  const [loading, pending] = useState(false);
  const [active, onActive] = useState<Key | null>(null);
  const [status, say] = useState("");
  async function enter(next: View) {
    if (next === "browse" || tools) {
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
    preview,
    say,
  );
  const { session, state, owner, editing, busy } = reader;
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
      !/^(Draft discarded|Preview restored|Saved to preview|[A-Za-z.:]+ (un)?locked)$/.test(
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
              utility || !preview
                ? undefined
                : {
                    ready: session !== undefined,
                    owner,
                    view: "browse",
                    busy: busy || loading,
                    status: loading ? "Opening editor…" : status,
                    setView: enter,
                    dismiss: () => say(""),
                  }
            }
          />
        )}
      </FieldContext.Provider>
    </MediaContext.Provider>
  );
}

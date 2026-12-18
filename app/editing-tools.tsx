"use client";
import { useEffect, useState, useRef } from "react";
import { Lock, Icon, type ToolbarControls } from "./account-toolbar";
import {
  fields,
  components,
  scopeId,
  parentLocked,
  isLocked,
  extraFields,
  type Key,
  type LockScope,
  type State,
} from "./fields";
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
export function FieldViewer({ preview: p }: { preview: Preview }) {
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

function MoreOptions({ preview: p }: { preview: Preview }) {
  return (
    <>
      {extraFields.map((k) => (
        <option
          key={k}
          value={k}
          disabled={p.view !== "admin" && isLocked(p.policy, k)}
        >
          {k}
        </option>
      ))}
    </>
  );
}

export type Preview = ToolbarControls & {
  field: Key | null;
  locked: boolean;
  toggleLock: () => void;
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

export function EditorMenu({ p, close }: { p: Preview; close: () => void }) {
  return (
    <>
      {" "}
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
            <MoreOptions preview={p} />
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
  );
}
export function LeftControl({ p }: { p: Preview }) {
  const draft = p.draft;
  return (
    <>
      {" "}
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
      ) : (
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
      )}
    </>
  );
}
export function SaveControl({ p }: { p: Preview }) {
  const draft = p.draft;
  return (
    <>
      {" "}
      {draft && (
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
      )}
    </>
  );
}

"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { useEditorAccount } from "../identity";
import { devSite } from "../preview-config";
import { uploader } from "./transfer.mjs";
type Entry = {
  id: string;
  file: File;
  state: string;
  message: string;
  progress: number;
};
function QueueItem({
  item,
  busy,
  retry,
  remove,
  check,
}: {
  item: Entry;
  busy: boolean;
  retry: () => void;
  remove: () => void;
  check: () => void;
}) {
  const [url, setUrl] = useState("");
  const accepted = item.state !== "rejected";
  useEffect(() => {
    if (!accepted) return;
    const src = URL.createObjectURL(item.file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [item.file, accepted]);
  const name = item.file.name;
  return (
    <li data-preview={url ? "true" : undefined}>
      <strong>{name}</strong>
      <p aria-live="polite">{item.message}</p>
      <progress
        max={100}
        value={item.progress}
        aria-label={"Transfer progress for " + name}
      />
      {item.state === "failed" && (
        <button
          type="button"
          disabled={busy}
          onClick={retry}
          aria-label={"Retry " + name}
        >
          Retry
        </button>
      )}
      {item.state === "draft" ? (
        <span className="upload-complete">Uploaded</span>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          aria-label={"Remove " + name}
        >
          Remove
        </button>
      )}
      {item.state === "review" && (
        <button type="button" disabled={busy} onClick={check}>
          Check status
        </button>
      )}
      {url && (
        <img
          className="upload-thumbnail"
          alt={"Preview of " + name}
          width="144"
          height="144"
          loading="lazy"
          decoding="async"
          src={url}
          onError={() => setUrl("")}
        />
      )}
    </li>
  );
}
export default function Upload({ signedIn }: { signedIn: boolean }) {
  const account = useEditorAccount();
  const simulated = account?.simulated;
  const picker = useRef<HTMLInputElement>(null),
    choose = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false);
  const [notice, say] = useState(""),
    [mode, setMode] = useState(signedIn ? "setup" : "signin");
  const [, refresh] = useReducer((x) => x + 1, 0);
  const engine = useRef<ReturnType<typeof uploader> | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    if (
      /(?:recovery_token|invite_token|confirmation_token|access_token|email_change_token)=/.test(
        location.hash,
      )
    ) {
      location.replace("/reset-password/" + location.hash);
      return;
    }
    let live = true;
    function end() {
      live = false;
      active.current?.abort();
      engine.current?.stop();
      setItems([]);
      setMode("signin");
      say(
        "Your website session ended. Sign in to continue. A save already accepted may still finish.",
      );
    }
    const session = uploader(refresh, end);
    engine.current = session;
    if (signedIn && devSite) setMode("ready");
    else if (signedIn)
      session
        .configure()
        .then(() => {
          if (live) setMode("ready");
        })
        .catch(() => {
          if (live) setMode("setup");
        });
    window.addEventListener("website-session-ended", end);
    return () => {
      live = false;
      window.removeEventListener("website-session-ended", end);
      active.current?.abort();
      session.stop();
    };
  }, [signedIn]);
  const disabled = mode !== "ready" || busy || (devSite && !account?.upload);
  const selected = items.some((i) => i.state !== "rejected"),
    done = selected && items.every((i) => i.state === "draft");
  function add(files: FileList | null) {
    if (disabled || !files || selected) return;
    const batch = Array.from(files, (file) => {
      const ok =
        ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
        file.size > 0 &&
        file.size <= 50000000;
      return {
        id: crypto.randomUUID(),
        file,
        state: ok ? "queued" : "rejected",
        message: ok
          ? "Ready to upload"
          : "Choose a JPEG, PNG or WebP photo up to 50 MB. Originals are not resized.",
        progress: 0,
      };
    });
    setItems((old) => old.concat(batch));
    if (picker.current) picker.current.value = "";
  }
  function clear() {
    active.current?.abort();
    active.current = null;
    items.forEach((item) => engine.current?.cleanup(item));
    setItems([]);
    setBusy(false);
    say("");
    requestAnimationFrame(() => choose.current?.focus());
  }
  async function run(list: Entry[]) {
    if (devSite || disabled || active.current) return;
    if (done) {
      clear();
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    say("");
    try {
      await engine.current!.run(list, controller);
    } catch (e) {
      if (!controller.signal.aborted)
        say(e instanceof Error ? e.message : "Transfer failed.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section className="paper block upload-workspace" data-upload-mode={mode}>
      <div className="wrap">
        <div
          className="upload-notice"
          role="status"
          id="upload-notice"
          hidden={mode === "ready" && !notice && !devSite}
        >
          {devSite && mode === "ready"
            ? "Dev site. You can review photos here. Uploads to Notion are disabled."
            : notice ||
              (simulated
                ? "Media Upload is view-only in this preview. No files will be sent."
                : mode === "signin"
                  ? "Sign in to your website account to upload photos."
                  : mode === "setup"
                    ? "Media Upload is currently unavailable. No files have been sent."
                    : "")}
          {!simulated && mode === "signin" && (
            <>
              {" "}
              <a href="/sign-in/">Sign in</a>
            </>
          )}
        </div>
        <div className="upload-tools">
          <h1>Media Upload</h1>
        </div>
        <form
          id="upload-batch"
          onSubmit={(e) => {
            e.preventDefault();
            run(items);
          }}
        >
          <fieldset id="upload-fields" disabled={disabled}>
            <legend className="upload-sr">Batch photos</legend>
            <div
              id="upload-drop"
              className="upload-drop"
              hidden={selected}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                add(e.dataTransfer.files);
              }}
            >
              <button
                className="button upload-picker"
                id="upload-choose"
                ref={choose}
                type="button"
                onClick={() => picker.current?.click()}
              >
                Choose Photos
              </button>
              <p id="upload-file-help">JPEG, PNG or WebP. Up to 50 MB each.</p>
              <input
                hidden
                tabIndex={-1}
                id="upload-photos"
                ref={picker}
                name="photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                aria-label="Choose photos"
                aria-describedby="upload-file-help"
                onChange={(e) => add(e.target.files)}
              />
            </div>
            <ul
              id="upload-queue"
              className="upload-queue"
              aria-label="Selected photos"
            >
              {items.map((item) => (
                <QueueItem
                  key={item.id}
                  item={item}
                  busy={busy}
                  retry={() => run([item])}
                  remove={() => {
                    engine.current?.cleanup(item);
                    setItems((old) => old.filter((x) => x !== item));
                  }}
                  check={() => engine.current?.check(item)}
                />
              ))}
            </ul>
          </fieldset>
          <div
            className="upload-actions"
            id="upload-actions"
            hidden={!selected}
          >
            <button
              className="button"
              type="submit"
              id="upload-start"
              disabled={
                devSite ||
                disabled ||
                (!done &&
                  !items.some((i) => ["queued", "failed"].includes(i.state)))
              }
            >
              {done ? "Finish" : "Upload"}
            </button>
            <button
              className="upload-secondary"
              type="button"
              id="upload-cancel"
              hidden={done}
              onClick={clear}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

import { onAuthChange } from "@netlify/identity";
import { createLimiter, runBounded, transferChunks } from "./media-upload-queue.mjs";
// Keep old emailed callbacks in the fragment on a fixed same-origin destination.
if (location.hash && /(?:recovery_token|invite_token|confirmation_token|access_token|email_change_token)=/.test(location.hash))
  location.replace("/reset-password/" + location.hash);
const workspace = document.querySelector("[data-upload-mode]");
if (workspace) {
  const notice = document.querySelector("#upload-notice"),
    fields = document.querySelector("#upload-fields"),
    queue = document.querySelector("#upload-queue"),
    start = document.querySelector("#upload-start"),
    cancel = document.querySelector("#upload-cancel"),
    actions = document.querySelector("#upload-actions"),
    picker = document.querySelector("#upload-photos"),
    choose = document.querySelector("#upload-choose"),
    batch = document.querySelector("#upload-batch");
  const mode = workspace.dataset.uploadMode;
  const chunkSlot = createLimiter(2), processingSlot = createLimiter(1), cleanupSlot = createLimiter(2);
  let items = [], activeRun = null, pendingProcessing = null, configured = false, sessionLost = false;
  const cancelled = () => new DOMException("Upload cancelled", "AbortError");
  const alive = (run) => { if (run.controller.signal.aborted) throw cancelled(); };
  const say = (text) => { notice.textContent = text; notice.hidden = !text; };
  const request = async (path, options = {}) => {
    if (sessionLost) throw Object.assign(Error("Sign in to continue."), { code: "signin" });
    const response = await fetch("/api/media-upload/" + path, { credentials: "same-origin", ...options });
    if (response.status === 401) { endSession(); throw Object.assign(Error("Sign in to your website account to continue."), { code: "signin" }); }
    const data = await response.json();
    if (!response.ok) throw Object.assign(Error(data.error || "Intake is unavailable."), { code: data.code });
    return data;
  };
  const call = async (run, path, options = {}) => {
    alive(run);
    const result = await request(path, { ...options, signal: run.controller.signal });
    alive(run);
    return result;
  };
  const pause = (run, ms) => new Promise((resolve, reject) => {
    alive(run);
    const signal = run.controller.signal;
    const abort = () => { clearTimeout(timer); reject(cancelled()); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
  const mutation = (id) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
  const finished = () => items.length > 0 && items.every(item => item.state === "draft");
  function update() {
    const selected = configured && mode === "ready" && items.some(item => item.state !== "rejected");
    actions.hidden = !selected;
    drop.hidden = selected;
    const complete = finished();
    start.textContent = complete ? "Finish" : "Upload";
    start.disabled = Boolean(activeRun) || (!complete && !items.some(i => ["queued", "failed"].includes(i.state)));
    cancel.hidden = complete;
    cancel.disabled = !items.length;
  }
  function state(item, value, message) {
    if (!items.includes(item)) return;
    item.state = value;
    item.status.textContent = message;
    item.retry.hidden = value !== "failed";
    item.retry.disabled = Boolean(activeRun);
    const finished = ["draft"].includes(value);
    item.remove.hidden = finished;
    item.done.hidden = !finished;
    item.done.textContent = "Uploaded";
    update();
  }
  function endSession() {
    if (sessionLost) return;
    sessionLost = true;
    const removed = items;
    items = []; configured = false;
    activeRun?.controller.abort(); activeRun = null;
    for (const item of removed) { releasePreview(item); item.li.remove(); }
    fields.disabled = true; picker.value = ""; update();
    say("Your website session ended. Sign in to continue. A save already accepted may still finish.");
    const link = document.createElement("a"); link.href = "/sign-in/"; link.textContent = " Sign in"; notice.append(link);
  }
  addEventListener("website-session-ended", endSession);
  onAuthChange(event => { if (event === "logout") endSession(); });
  function cleanup(item) {
    if (!item.session || ["draft"].includes(item.state)) return;
    // This endpoint refuses to remove a claimed background save. It never deletes Notion records.
    cleanupSlot(() => request("chunks/cancel", mutation(item.session))).then(result => {
      if (pendingProcessing === item.session && ["cancelled", "draft", "failed"].includes(result.state)) pendingProcessing = null;
    }).catch(() => {});
  }
  function releasePreview(item) {
    if (item.previewURL) URL.revokeObjectURL(item.previewURL);
    item.previewURL = null;
    if (item.preview) { item.preview.removeAttribute("src"); item.preview.hidden = true; }
  }
  function showPreview(item) {
    if (!item.preview || item.previewURL || item.previewFailed) return;
    item.previewURL = URL.createObjectURL(item.file);
    item.preview.src = item.previewURL;
    item.preview.hidden = false;
  }
  addEventListener("pagehide", () => items.forEach(releasePreview));
  addEventListener("pageshow", () => items.forEach(showPreview));
  function addFiles(files) {
    if (activeRun || sessionLost) return;
    for (const file of files) {
      const li = document.createElement("li"), name = document.createElement("strong"),
        status = document.createElement("p"), progress = document.createElement("progress"),
        retry = document.createElement("button"), remove = document.createElement("button"), done = document.createElement("span");
      name.textContent = file.name;
      status.setAttribute("aria-live", "polite");
      progress.max = 100; progress.value = 0;
      progress.setAttribute("aria-label", "Transfer progress for " + file.name);
      retry.type = remove.type = "button";
      retry.textContent = "Retry"; remove.textContent = "Remove";
      retry.hidden = done.hidden = true;
      done.className = "upload-complete";
      retry.setAttribute("aria-label", "Retry " + file.name);
      remove.setAttribute("aria-label", "Remove " + file.name);
      li.append(name, status, progress, retry, remove, done); queue.append(li);
      const item = { file, li, status, progress, retry, remove, done, state: "queued" };
      items.push(item);
      retry.addEventListener("click", () => run([item]));
      remove.addEventListener("click", () => {
        if (activeRun) return;
        items = items.filter(i => i !== item); releasePreview(item); cleanup(item); li.remove(); update();
      });
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 50_000_000)
        state(item, "rejected", "Choose a JPEG, PNG or WebP photo up to 50 MB. Originals are not resized.");
      else {
        const preview = item.preview = document.createElement("img");
        preview.className = "upload-thumbnail";
        preview.alt = "Preview of " + file.name;
        preview.width = preview.height = 144;
        preview.loading = "lazy";
        preview.decoding = "async";
        preview.addEventListener("error", () => { item.previewFailed = true; releasePreview(item); delete li.dataset.preview; });
        li.dataset.preview = "true";
        li.append(preview);
        showPreview(item);
        state(item, "queued", "Ready to upload");
      }
    }
    picker.value = ""; update();
  }
  choose.addEventListener("click", () => { if (!fields.disabled && !activeRun && !drop.hidden) picker.click(); });
  picker.addEventListener("change", () => addFiles(picker.files));
  const drop = document.querySelector("#upload-drop");
  for (const event of ["dragover", "drop"]) drop.addEventListener(event, e => {
    e.preventDefault();
    if (mode !== "ready" || fields.disabled || activeRun || drop.hidden) return;
    if (event === "drop") addFiles(e.dataTransfer.files);
  });
  cancel.addEventListener("click", () => {
    const removed = items, run = activeRun;
    items = []; activeRun = null;
    run?.controller.abort();
    for (const item of removed) { releasePreview(item); item.li.remove(); cleanup(item); }
    fields.disabled = mode !== "ready";
    picker.value = ""; update();
    say("");
  });
  async function waitForPrevious(item, run) {
    for (let n = 0; pendingProcessing && pendingProcessing !== item.session; n++) {
      alive(run);
      if (n >= 480) throw Error("An earlier save needs its status checked before another upload can start.");
      item.status.textContent = "Waiting for the earlier Notion save to finish…";
      const id = pendingProcessing;
      let status;
      try { status = await call(run, "chunks/status?id=" + id); }
      catch (error) { if (error.code === "expired") { if (pendingProcessing === id) pendingProcessing = null; continue; } throw error; }
      if (["draft", "failed", "cancelled"].includes(status.state)) {
        if (pendingProcessing === id) pendingProcessing = null;
      } else if (status.state === "review") throw Error("An earlier save needs owner review before another upload can start.");
      else await pause(run, 2000);
    }
  }
  async function transfer(item, run) {
    alive(run);
    if (!item.session) {
      const session = await call(run, "chunks/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: item.file.name, size: item.file.size, hash: item.hash }) });
      item.session = session.id; item.chunkSize = session.chunkSize; item.received = new Set();
    }
    const current = await call(run, "chunks/status?id=" + item.session);
    if (["draft"].includes(current.state)) {
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.progress.value = 100; return current;
    }
    if (["failed", "review", "cancelled"].includes(current.state)) {
      if (current.state === "review") throw Object.assign(Error(current.message), { code: "reconcile" });
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.session = null; return transfer(item, run);
    }
    if (current.state === "transferring") await transferChunks(item, (path, options) => call(run, path, options), chunkSlot, received => {
      alive(run);
      item.progress.value = Math.round(received / item.file.size * 100);
      item.status.textContent = `Uploading ${item.progress.value}%`;
    });
    alive(run); item.progress.value = 100;
    item.status.textContent = "Transfer complete — waiting to save in Notion…";
    return processingSlot(async () => {
      alive(run); await waitForPrevious(item, run); alive(run);
      pendingProcessing = item.session;
      if (current.state === "transferring") {
        const started = await fetch("/api/media-upload/process", { ...mutation(item.session), credentials: "same-origin", signal: run.controller.signal });
        alive(run);
        if (started.status === 401) { endSession(); throw cancelled(); }
        if (!started.ok) throw Error("Processing could not start. Retry to check this upload.");
      }
      item.status.textContent = "Transfer complete — saving in Notion…";
      for (let attempt = 0; attempt < 480; attempt++) {
        await pause(run, 2000);
        const status = await call(run, "chunks/status?id=" + item.session);
        if (["draft"].includes(status.state)) { pendingProcessing = null; return status; }
        if (status.state === "transferring" && attempt >= 5) throw Error("Processing did not start. Retry to resume this upload, or reload to refresh your Netlify session.");
        if (["failed", "review", "cancelled"].includes(status.state)) {
          if (status.state !== "review") { pendingProcessing = null; item.session = null; }
          throw Object.assign(Error(status.message || "Upload cancelled."), { code: status.state === "review" ? "reconcile" : status.code });
        }
      }
      throw Object.assign(Error("Processing is taking longer than expected. Check status before resending."), { code: "reconcile" });
    });
  }
  async function run(selected) {
    if (activeRun || sessionLost) return;
    const run = { controller: new AbortController() };
    activeRun = run; fields.disabled = true; say("");
    for (const item of items) { item.retry.disabled = true; item.remove.disabled = true; }
    update();
    try {
      await runBounded(selected.filter(item => ["queued", "failed"].includes(item.state)), 2, async item => {
        alive(run);
        try {
          state(item, "uploading", "Checking photo…");
          const bytes = await item.file.arrayBuffer(); alive(run);
          item.hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
          alive(run);
          const result = await transfer(item, run); alive(run);
          state(item, result.state, result.message);
        } catch (error) {
          if (run.controller.signal.aborted) throw cancelled();
          if (error.code === "expired") { if (pendingProcessing === item.session) pendingProcessing = null; item.session = null; }
          state(item, error.code === "reconcile" ? "review" : "failed", error.message);
          if (error.code === "reconcile" && !item.check) {
            const check = item.check = document.createElement("button");
            check.type = "button"; check.textContent = "Check status";
            check.addEventListener("click", async () => {
              if (!items.includes(item) || activeRun) return;
              try {
                const receipt = await request("chunks/receipt?id=" + item.session);
                if (!items.includes(item)) return;
                if (["draft", "retryable"].includes(receipt.state) && pendingProcessing === item.session) pendingProcessing = null;
                state(item, receipt.state === "draft" ? "draft" : receipt.state === "retryable" ? "failed" : "review", receipt.state === "draft" ? "Saved in Notion." : receipt.state === "retryable" ? "Not saved. It is safe to retry." : "Awaiting owner review; do not resend.");
              } catch { if (items.includes(item)) item.status.textContent = "No confirmed receipt. Ask the site owner to check before resending."; }
            });
            item.li.append(check);
          }
        }
      });
    } catch (error) { if (!run.controller.signal.aborted) say(error.message); }
    finally {
      if (activeRun === run) {
        activeRun = null; fields.disabled = false;
        for (const item of items) { item.retry.disabled = false; item.remove.disabled = false; }
        update();
      }
    }
  }
  batch.addEventListener("submit", e => {
    e.preventDefault();
    if (activeRun) return;
    if (finished()) {
      for (const item of items) { releasePreview(item); item.li.remove(); }
      items = []; picker.value = ""; say(""); update(); choose.focus();
      return;
    }
    run(items.filter(i => ["queued", "failed"].includes(i.state)));
  });
  async function boot() {
    try {
      if (mode !== "ready") return;
      fields.disabled = true; await request("chunks/config"); if (sessionLost) return; configured = true; fields.disabled = false; update();
    } catch {
      if (sessionLost) return;
      fields.disabled = true;
      say("Media intake is unavailable. Reload to refresh your Netlify preview session; if this persists, the Notion connection needs owner setup.");
    }
  }
  update();
  boot();
}

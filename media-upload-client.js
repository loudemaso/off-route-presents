import { createLimiter, runBounded, transferChunks } from "./media-upload-queue.mjs";
// Keep old emailed callbacks in the fragment on a fixed same-origin destination.
if (
  location.hash &&
  /(?:recovery_token|invite_token|confirmation_token|access_token|email_change_token)=/.test(
    location.hash,
  )
)
  location.replace("/reset-password/" + location.hash);
const workspace = document.querySelector("[data-upload-mode]");
if (workspace) {
  const notice = document.querySelector("#upload-notice"),
    fields = document.querySelector("#upload-fields"),
    queue = document.querySelector("#upload-queue"),
    start = document.querySelector("#upload-start"),
    picker = document.querySelector("#upload-photos"),
    batch = document.querySelector("#upload-batch"),
    summary = document.querySelector("#upload-summary");
  const mode = workspace.dataset.uploadMode;
  const chunkSlot = createLimiter(2),
    processingSlot = createLimiter(1);
  let items = [],
    busy = false,
    pendingProcessing = null;
  const say = (text) => {
    notice.textContent = text;
  };
  const request = async (path, options) => {
    const response = await fetch("/api/media-upload/" + path, {
      credentials: "same-origin",
      ...options,
    });
    const data = await response.json();
    if (!response.ok)
      throw Object.assign(Error(data.error || "Intake is unavailable."), {
        code: data.code,
      });
    return data;
  };
  function update() {
    start.disabled =
      busy || !items.some((i) => ["queued", "failed"].includes(i.state));
    summary.textContent = items.length
      ? `${items.filter((i) => ["draft", "duplicate"].includes(i.state)).length} of ${items.length} photos finished.`
      : "";
  }
  function state(item, value, message) {
    item.state = value;
    item.status.textContent = message;
    item.retry.hidden = value !== "failed";
    item.retry.disabled = busy;
    update();
  }
  function addFiles(files) {
    if (busy) return;
    for (const file of files) {
      const li = document.createElement("li"),
        name = document.createElement("strong"),
        status = document.createElement("p"),
        progress = document.createElement("progress"),
        retry = document.createElement("button"),
        remove = document.createElement("button");
      name.textContent = file.name;
      status.setAttribute("aria-live", "polite");
      progress.max = 100;
      progress.value = 0;
      progress.setAttribute("aria-label", "Transfer progress for " + file.name);
      retry.type = remove.type = "button";
      retry.textContent = "Retry";
      remove.textContent = "Remove";
      retry.hidden = true;
      retry.setAttribute("aria-label", "Retry " + file.name);
      remove.setAttribute("aria-label", "Remove " + file.name);
      li.append(name, status, progress, retry, remove);
      queue.append(li);
      const item = {
        file,
        li,
        status,
        progress,
        retry,
        remove,
        state: "queued",
      };
      items.push(item);
      retry.addEventListener("click", () => run([item]));
      remove.addEventListener("click", () => {
        if (busy) return;
        items = items.filter((i) => i !== item);
        if (item.session)
          request("chunks/cancel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: item.session }),
          }).catch(() => {});
        li.remove();
        update();
      });
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        !file.size ||
        file.size > 50_000_000
      )
        state(
          item,
          "rejected",
          "Choose a JPEG, PNG or WebP photo up to 50 MB. Originals are not resized.",
        );
      else state(item, "queued", "Ready to upload");
    }
    picker.value = "";
    update();
  }
  picker.addEventListener("change", () => addFiles(picker.files));
  const drop = document.querySelector("#upload-drop");
  for (const event of ["dragover", "drop"])
    drop.addEventListener(event, (e) => {
      e.preventDefault();
      if (mode !== "ready" || fields.disabled || busy) return;
      if (event === "drop") addFiles(e.dataTransfer.files);
    });
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function transfer(item) {
    if (!item.session) {
      const session = await request("chunks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: item.file.name,
          size: item.file.size,
          hash: item.hash,
        }),
      });
      item.session = session.id;
      item.chunkSize = session.chunkSize;
      item.received = new Set();
    }
    const current = await request("chunks/status?id=" + item.session);
    if (["draft", "duplicate"].includes(current.state)) {
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.progress.value = 100;
      return current;
    }
    if (["failed", "review"].includes(current.state)) {
      if (current.state === "review")
        throw Object.assign(Error(current.message), { code: "reconcile" });
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.session = null;
      return transfer(item);
    }
    if (current.state === "transferring") {
      await transferChunks(item, request, chunkSlot, (received) => {
        item.progress.value = Math.round(received / item.file.size * 100);
        item.status.textContent = `Uploading ${item.progress.value}%`;
      });
    }
    item.progress.value = 100;
    item.status.textContent = "Transfer complete — waiting to save Draft…";
    // Only one Notion job is initiated/polled at a time in this tab. The next
    // photo can still transfer while this slot is occupied.
    return processingSlot(async () => {
      if (pendingProcessing && pendingProcessing !== item.session)
        throw Error("Another photo is still saving or needs its status checked. Retry after it finishes.");
      pendingProcessing = item.session;
      if (current.state === "transferring") {
        // Netlify acknowledges a background invocation with an empty 202 response.
        const started = await fetch("/api/media-upload/process", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.session }),
        });
        if (!started.ok)
          throw Error("Processing could not start. Retry to check this upload.");
      }
      item.status.textContent = "Transfer complete — saving Draft in Notion…";
      for (let attempt = 0; attempt < 480; attempt++) {
        await pause(2000);
        const status = await request("chunks/status?id=" + item.session);
        if (["draft", "duplicate"].includes(status.state)) {
          pendingProcessing = null;
          return status;
        }
        if (status.state === "transferring" && attempt >= 5)
          throw Error(
            "Processing did not start. Retry to resume this upload, or reload to refresh your Netlify session.",
          );
        if (["failed", "review"].includes(status.state)) {
          if (status.state === "failed") {
            pendingProcessing = null;
            item.session = null;
          }
          throw Object.assign(Error(status.message), {
            code: status.state === "review" ? "reconcile" : status.code,
          });
        }
      }
      throw Object.assign(
        Error(
          "Processing is taking longer than expected. Check status before resending.",
        ),
        { code: "reconcile" },
      );
    });
  }
  async function run(selected) {
    if (busy) return;
    busy = true;
    fields.disabled = true;
    for (const item of items) {
      item.retry.disabled = true;
      item.remove.disabled = true;
    }
    update();
    try {
      await runBounded(selected.filter((item) => ["queued", "failed"].includes(item.state)), 2, async (item) => {
        try {
          state(item, "uploading", "Checking photo…");
          const bytes = await item.file.arrayBuffer();
          item.hash = Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
          const result = await transfer(item);
          state(item, result.state, result.message);
        } catch (error) {
          if (error.code === "expired") {
            if (pendingProcessing === item.session) pendingProcessing = null;
            item.session = null;
          }
          state(
            item,
            error.code === "reconcile" ? "review" : "failed",
            error.message,
          );
          if (error.code === "reconcile") {
            const check = document.createElement("button");
            check.type = "button";
            check.textContent = "Check status";
            check.addEventListener("click", async () => {
              try {
                const receipt = await request("status?hash=" + item.hash);
                item.status.textContent =
                  receipt.state === "draft"
                    ? "Saved as Draft."
                    : receipt.state === "retryable"
                      ? "Not saved. It is safe to retry."
                      : "Awaiting owner review; do not resend.";
                if (["draft", "retryable"].includes(receipt.state) && pendingProcessing === item.session)
                  pendingProcessing = null;
                if (receipt.state === "draft")
                  state(item, "draft", item.status.textContent);
                else if (receipt.state === "retryable")
                  state(item, "failed", item.status.textContent);
              } catch {
                item.status.textContent =
                  "No confirmed receipt. Ask the site owner to check before resending.";
              }
            });
            item.li.append(check);
          }
          if (error.retryAfter)
            await new Promise((resolve) =>
              setTimeout(resolve, Math.min(error.retryAfter, 60) * 1000),
            );
        }
      });
    } finally {
      busy = false;
      fields.disabled = false;
      for (const item of items) {
        item.retry.disabled = false;
        item.remove.disabled = false;
      }
      update();
    }
  }
  batch.addEventListener("submit", (e) => {
    e.preventDefault();
    run(items.filter((i) => ["queued", "failed"].includes(i.state)));
  });
  async function boot() {
    try {
      if (mode === "setup") return;
      if (mode === "ready") {
        fields.disabled = true;
        await request("chunks/config");
        fields.disabled = false;
        update();
      }
    } catch {
      fields.disabled = true;
      say(
        "Media intake is unavailable. Reload to refresh your Netlify preview session; if this persists, the Notion connection needs owner setup.",
      );
    }
  }
  boot();
}

// Same-origin transfer protocol shared with the protected Draft uploader.
// React owns the queue UI. Keep chunk receipts between retries.
import {
  createLimiter,
  runBounded,
  transferChunks,
} from "../../media-upload-queue.mjs";
export function uploader(update, endSession) {
  const state = (item, value, message) => {
    item.state = value;
    item.message = message;
    update();
  };
  let sessionLost = false,
    pendingProcessing = null;
  const chunkSlot = createLimiter(2),
    processingSlot = createLimiter(1),
    cleanupSlot = createLimiter(2);
  const cancelled = () => new DOMException("Upload cancelled", "AbortError");
  const alive = (run) => {
    if (run.controller.signal.aborted) throw cancelled();
  };
  const request = async (path, options = {}) => {
    if (sessionLost)
      throw Object.assign(Error("Sign in to continue."), { code: "signin" });
    const response = await fetch("/api/media-upload/" + path, {
      credentials: "same-origin",
      ...options,
    });
    if (response.status === 401) {
      endSession();
      throw Object.assign(
        Error("Sign in to your website account to continue."),
        { code: "signin" },
      );
    }
    const data = await response.json();
    if (!response.ok)
      throw Object.assign(Error(data.error || "Intake is unavailable."), {
        code: data.code,
      });
    return data;
  };
  const call = async (run, path, options = {}) => {
    alive(run);
    const result = await request(path, {
      ...options,
      signal: run.controller.signal,
    });
    alive(run);
    return result;
  };
  const pause = (run, ms) =>
    new Promise((resolve, reject) => {
      alive(run);
      const signal = run.controller.signal;
      const abort = () => {
        clearTimeout(timer);
        reject(cancelled());
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, ms);
      signal.addEventListener("abort", abort, { once: true });
    });
  const mutation = (id) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  function cleanup(item) {
    if (!item.session || ["draft"].includes(item.state)) return;
    // This endpoint refuses to remove a claimed background save. It never deletes Notion records.
    cleanupSlot(() => request("chunks/cancel", mutation(item.session)))
      .then((result) => {
        if (
          pendingProcessing === item.session &&
          ["cancelled", "draft", "failed"].includes(result.state)
        )
          pendingProcessing = null;
      })
      .catch(() => {});
  }
  async function waitForPrevious(item, run) {
    for (
      let n = 0;
      pendingProcessing && pendingProcessing !== item.session;
      n++
    ) {
      alive(run);
      if (n >= 480)
        throw Error(
          "An earlier save needs its status checked before another upload can start.",
        );
      item.message = "Waiting for the earlier Notion save to finish…";
      const id = pendingProcessing;
      let status;
      try {
        status = await call(run, "chunks/status?id=" + id);
      } catch (error) {
        if (error.code === "expired") {
          if (pendingProcessing === id) pendingProcessing = null;
          continue;
        }
        throw error;
      }
      if (["draft", "failed", "cancelled"].includes(status.state)) {
        if (pendingProcessing === id) pendingProcessing = null;
      } else if (status.state === "review")
        throw Error(
          "An earlier save needs owner review before another upload can start.",
        );
      else {
        update();
        await pause(run, 2000);
      }
    }
  }
  async function transfer(item, run) {
    alive(run);
    if (!item.session) {
      const session = await call(run, "chunks/start", {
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
    const current = await call(run, "chunks/status?id=" + item.session);
    if (["draft"].includes(current.state)) {
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.progress = 100;
      return current;
    }
    if (["failed", "review", "cancelled"].includes(current.state)) {
      if (current.state === "review")
        throw Object.assign(Error(current.message), { code: "reconcile" });
      if (pendingProcessing === item.session) pendingProcessing = null;
      item.session = null;
      return transfer(item, run);
    }
    if (current.state === "transferring")
      await transferChunks(
        item,
        (path, options) => call(run, path, options),
        chunkSlot,
        (received) => {
          alive(run);
          item.progress = Math.round((received / item.file.size) * 100);
          item.message = `Uploading ${item.progress}%`;
          update();
        },
      );
    alive(run);
    item.progress = 100;
    item.message = "Transfer complete — waiting to save in Notion…";
    return processingSlot(async () => {
      alive(run);
      await waitForPrevious(item, run);
      alive(run);
      pendingProcessing = item.session;
      if (current.state === "transferring") {
        const started = await fetch("/api/media-upload/process", {
          ...mutation(item.session),
          credentials: "same-origin",
          signal: run.controller.signal,
        });
        alive(run);
        if (started.status === 401) {
          endSession();
          throw cancelled();
        }
        if (!started.ok)
          throw Error(
            "Processing could not start. Retry to check this upload.",
          );
      }
      item.message = "Transfer complete — saving in Notion…";
      for (let attempt = 0; attempt < 480; attempt++) {
        update();
        await pause(run, 2000);
        const status = await call(run, "chunks/status?id=" + item.session);
        if (["draft"].includes(status.state)) {
          pendingProcessing = null;
          return status;
        }
        if (status.state === "transferring" && attempt >= 5)
          throw Error(
            "Processing did not start. Retry to resume this upload, or reload to refresh your Netlify session.",
          );
        if (["failed", "review", "cancelled"].includes(status.state)) {
          if (status.state !== "review") {
            pendingProcessing = null;
            item.session = null;
          }
          throw Object.assign(Error(status.message || "Upload cancelled."), {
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

  async function run(selected, controller) {
    const run = { controller };
    await runBounded(
      selected.filter((item) => ["queued", "failed"].includes(item.state)),
      2,
      async (item) => {
        alive(run);
        try {
          state(item, "uploading", "Checking photo…");
          const bytes = await item.file.arrayBuffer();
          alive(run);
          item.hash = Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
          alive(run);
          const result = await transfer(item, run);
          alive(run);
          state(item, result.state, result.message);
        } catch (error) {
          if (run.controller.signal.aborted) throw cancelled();
          if (error.code === "expired") {
            if (pendingProcessing === item.session) pendingProcessing = null;
            item.session = null;
          }
          state(
            item,
            error.code === "reconcile" ? "review" : "failed",
            error.message,
          );
        }
      },
    );
  }
  async function check(item) {
    try {
      const receipt = await request("chunks/receipt?id=" + item.session);
      if (
        ["draft", "retryable"].includes(receipt.state) &&
        pendingProcessing === item.session
      )
        pendingProcessing = null;
      state(
        item,
        receipt.state === "draft"
          ? "draft"
          : receipt.state === "retryable"
            ? "failed"
            : "review",
        receipt.state === "draft"
          ? "Saved in Notion."
          : receipt.state === "retryable"
            ? "Not saved. It is safe to retry."
            : "Awaiting owner review; do not resend.",
      );
    } catch {
      state(
        item,
        "review",
        "No confirmed receipt. Ask the site owner to check before resending.",
      );
    }
  }
  return {
    run,
    check,
    cleanup,
    configure: () => request("chunks/config"),
    stop() {
      sessionLost = true;
    },
  };
}

import {
  login,
  logout,
  getSettings,
  handleAuthCallback,
  acceptInvite,
  updateUser,
} from "@netlify/identity";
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
  let items = [],
    busy = false,
    callback;
  const say = (text) => {
    notice.textContent = text;
  };
  const request = async (path, options) => {
    const response = await fetch("/api/media-upload/" + path, {
      credentials: "same-origin",
      ...options,
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Intake is unavailable.");
    return data;
  };
  const details = () => {
    const result = { credit: batch.elements.credit.value.trim() };
    for (const kind of ["events", "artists", "posts"])
      result[kind] = [...batch.elements[kind].selectedOptions].map(
        (o) => o.value,
      );
    return result;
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
        li.remove();
        update();
      });
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        !file.size ||
        file.size > 3_000_000
      )
        state(
          item,
          "rejected",
          "Choose a JPEG, PNG or WebP photo up to 3 MB. Export a smaller copy; no resizing happens here.",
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
  function transfer(item, metadata) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/media-upload/photo");
      xhr.timeout = 55000;
      xhr.responseType = "json";
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          item.progress.value = Math.round((e.loaded / e.total) * 100);
          item.status.textContent =
            e.loaded === e.total
              ? "Transfer complete — saving Draft in Notion…"
              : `Uploading ${item.progress.value}%`;
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
        else
          reject(
            Object.assign(
              Error(
                xhr.response?.error ||
                  "Upload did not finish. Check status before retrying.",
              ),
              {
                code: xhr.response?.code,
                retryAfter: Number(xhr.getResponseHeader("Retry-After")),
              },
            ),
          );
      };
      xhr.onerror = xhr.ontimeout = () =>
        reject(
          Object.assign(
            Error("Connection interrupted. Check status before retrying."),
            { code: "reconcile" },
          ),
        );
      const form = new FormData();
      form.append("photo", item.file, item.file.name);
      form.append("metadata", JSON.stringify(metadata));
      xhr.send(form);
    });
  }
  async function run(selected) {
    if (busy) return;
    busy = true;
    fields.disabled = true;
    const metadata = details();
    for (const item of items) {
      item.retry.disabled = true;
      item.remove.disabled = true;
    }
    update();
    try {
      for (const item of selected) {
        if (!["queued", "failed"].includes(item.state)) continue;
        try {
          state(item, "uploading", "Checking photo…");
          const bytes = await item.file.arrayBuffer();
          item.hash = Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
          const result = await transfer(item, metadata);
          state(item, result.state, result.message);
        } catch (error) {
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
      }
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
  document
    .querySelector("#upload-logout")
    .addEventListener("click", async () => {
      try {
        await logout();
        location.reload();
      } catch {
        say("Sign out could not finish. Please try again.");
      }
    });
  document
    .querySelector("#upload-signin")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = form.querySelector("button");
      button.disabled = true;
      try {
        await login(form.elements.email.value, form.elements.password.value);
        form.elements.password.value = "";
        location.reload();
      } catch {
        say(
          "Sign in did not finish. Check your invited account details or ask the site owner.",
        );
      } finally {
        button.disabled = false;
      }
    });
  document
    .querySelector("#upload-invite")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = form.querySelector("button");
      button.disabled = true;
      try {
        if (callback?.type === "invite")
          await acceptInvite(callback.token, form.elements.password.value);
        else if (callback?.type === "recovery")
          await updateUser({ password: form.elements.password.value });
        else throw Error("No invitation");
        form.elements.password.value = "";
        location.reload();
      } catch {
        say(
          "This invitation or recovery link could not be completed. Ask the site owner for help.",
        );
      } finally {
        button.disabled = false;
      }
    });
  async function boot() {
    if (mode === "setup") return;
    try {
      const settings = await getSettings();
      if (!settings.disableSignup) {
        fields.disabled = true;
        say(
          "Invite-only sign-in must be configured before intake can be used.",
        );
        return;
      }
      callback = await handleAuthCallback();
      if (
        (callback?.type === "invite" && callback.token) ||
        (callback?.type === "recovery" && callback.user)
      ) {
        document.querySelector("#upload-signin").hidden = true;
        document.querySelector("#upload-invite").hidden = false;
        fields.disabled = true;
        return;
      }
      if (callback?.user) {
        location.replace("/media-upload/");
        return;
      }
      if (mode === "ready") {
        fields.disabled = true;
        const data = await request("options");
        for (const kind of ["events", "artists", "posts"]) {
          const select = batch.elements[kind];
          for (const item of data.options[kind]) {
            const option = document.createElement("option");
            option.value = item.id;
            option.textContent = item.name;
            select.append(option);
          }
          if (!data.options[kind].length) {
            select.disabled = true;
            select.setAttribute(
              "aria-label",
              kind + " — no published test items",
            );
          }
        }
        fields.disabled = false;
        update();
      }
    } catch {
      fields.disabled = true;
      say(
        "Invite-only sign-in or isolated intake is unavailable. No uploads can be sent. Please ask the site owner to finish setup.",
      );
    }
  }
  boot();
}

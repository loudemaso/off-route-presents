import { layout } from "./render.mjs";
export function renderUploadPage({
  mode = "setup",
  version = "test",
  destination = "Media",
} = {}) {
  const messages = {
    setup:
      "Uploads are not activated on this preview. The existing Notion connection must be available to this branch’s functions. No files can be sent yet.",
    signin:
      "Sign in to your website account to upload photos.",
    forbidden:
      "This account does not have uploader access. Ask the site owner to check your role.",
    ready: "",
  };
  return layout(
    "/media-upload/",
    "Media upload",
    ` <section class="paper block upload-workspace" data-upload-mode="${mode}"><div class="wrap"><div class="upload-notice" role="status" id="upload-notice" ${mode === "ready" ? "hidden" : ""}>${messages[mode]}${mode === "signin" ? ' <a href="/sign-in/">Sign in</a>' : ""}</div>
 <div class="upload-tools"><h1>Media Upload</h1></div>
 <form id="upload-batch"><fieldset id="upload-fields" ${mode === "ready" ? "" : "disabled"}><legend class="upload-sr">Batch photos</legend><div class="upload-files-only"><div class="upload-files"><div id="upload-drop" class="upload-drop"><button class="button upload-picker" id="upload-choose" type="button">Choose Photos</button><p id="upload-file-help">JPEG, PNG or WebP. Up to 50 MB each.</p><input hidden tabindex="-1" id="upload-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Choose photos" aria-describedby="upload-file-help"></div><ul id="upload-queue" class="upload-queue" aria-label="Selected photos"></ul></div></div></fieldset><div class="upload-actions" id="upload-actions" hidden><button class="button" type="submit" id="upload-start" disabled>Upload</button><button class="upload-secondary" type="button" id="upload-cancel" disabled>Cancel</button></div></form></div></section><script type="module" src="/media-upload.js"></script>`,
    version,
  );
}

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
      "Your Netlify preview session is missing or expired. Reload this page to sign in to Netlify. No separate website account is needed.",
    forbidden:
      "This account does not have uploader access. Ask the site owner to check your role.",
    ready: "",
  };
  return layout(
    "/media-upload/",
    "Media upload",
    ` <section class="paper block upload-workspace" data-upload-mode="${mode}"><div class="wrap"><div class="upload-notice" role="status" id="upload-notice" ${mode === "ready" ? "hidden" : ""}>${messages[mode]}</div>
 <div class="upload-tools"><h1>Media Upload</h1></div>
 <form id="upload-batch"><fieldset id="upload-fields" ${mode === "ready" ? "" : "disabled"}><legend class="upload-sr">Batch photos</legend><div class="upload-files-only"><div class="upload-files"><div id="upload-drop" class="upload-drop"><p>JPEG, PNG or WebP</p><p>Up to 50 MB each. Original proportions, no resizing.</p><button class="button upload-picker" id="upload-choose" type="button">Choose Photos</button><input hidden tabindex="-1" id="upload-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Choose photos" aria-describedby="upload-file-help"></div><p id="upload-file-help" class="upload-hint">Use the file picker or drop files in this area. Up to two photos move through the queue together; a failed photo won't stop the batch. Keep this tab open until finished.</p><ul id="upload-queue" class="upload-queue" aria-label="Selected photos"></ul></div></div></fieldset><div class="upload-actions"><button class="button" type="submit" id="upload-start" disabled>Upload</button><button class="upload-secondary" type="button" id="upload-cancel" disabled>Cancel</button></div></form><p id="upload-summary" role="status" aria-live="polite"></p></div></section><script type="module" src="/media-upload.js"></script>`,
    version,
  );
}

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
    ready: `Add photos to the ${destination} table as Drafts. Review and publishing happen separately.`,
  };
  return layout(
    "/media-upload/",
    "Media upload",
    `<section class="intro upload-intro"><div class="wrap"><p class="kicker">Private workspace</p><h1>Bring the night back</h1><p>Add photos, keep the memories moving.</p></div></section>
 <section class="paper block upload-workspace" data-upload-mode="${mode}"><div class="wrap"><div class="upload-notice" role="status" id="upload-notice">${messages[mode]}</div>
 <div class="upload-tools"><h2>One batch, one story</h2></div>
 <form id="upload-batch"><fieldset id="upload-fields" ${mode === "ready" ? "" : "disabled"}><legend class="upload-sr">Batch photos</legend><div class="upload-files-only"><div class="upload-files"><h3>Drop your photos here</h3><div id="upload-drop" class="upload-drop"><p>JPEG, PNG or WebP</p><p>Up to 50 MB each. Original proportions, no resizing.</p><label class="button upload-picker" for="upload-photos">Choose photos</label><input id="upload-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Choose photos" aria-describedby="upload-file-help"></div><p id="upload-file-help" class="upload-hint">Use the file picker or drop files in this area. Up to two photos move through the queue together; a failed photo won't stop the batch. Keep this tab open until finished.</p><ul id="upload-queue" class="upload-queue" aria-label="Selected photos"></ul><button class="button" type="submit" id="upload-start" disabled>Save Drafts</button><p class="upload-hint">Nothing is published from this screen. Add credit and event, artist or post links in Notion afterward.</p></div></div></fieldset></form><p id="upload-summary" role="status" aria-live="polite"></p></div></section><script type="module" src="/media-upload.js"></script>`,
    version,
  );
}

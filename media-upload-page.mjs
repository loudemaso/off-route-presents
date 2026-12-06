import { layout } from "./render.mjs";
export function renderUploadPage({
  mode = "setup",
  version = "test",
  destination = "Media",
} = {}) {
  const messages = {
    setup:
      "Uploads are not activated on this preview. A dedicated uploader connection and invite-only sign-in need to be configured by the site owner. No files can be sent yet.",
    signin: "Sign in with your invited uploader account to add photos.",
    forbidden:
      "This account does not have uploader access. Ask the site owner to check your role.",
    ready: `Add web-ready photos to the ${destination} table as Drafts. Review and publishing happen separately.`,
  };
  return layout(
    "/media-upload/",
    "Media upload",
    `<section class="intro upload-intro"><div class="wrap"><p class="kicker">Private workspace</p><h1>Bring the night back</h1><p>Add photos, keep the memories moving.</p></div></section>
 <section class="paper block upload-workspace" data-upload-mode="${mode}"><div class="wrap"><div class="upload-notice" role="status" id="upload-notice">${messages[mode]}</div>
 <form id="upload-signin" class="upload-auth" ${["signin", "setup"].includes(mode) ? "" : "hidden"}><h2>Welcome back</h2><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button class="button" type="submit">Sign in</button></form>
 <details class="upload-auth" id="upload-recovery-help"><summary>Forgot password?</summary><form id="upload-recovery"><label>Account email<input name="email" type="email" autocomplete="username" required></label><button class="button" type="submit">Send reset email</button><p id="upload-recovery-status" role="status" aria-live="polite"></p></form><p class="upload-hint">If the email opens the public homepage, keep the recovery fragment in your own address bar and replace only the address before # with <strong>https://feature-gallery--off-route-presents.netlify.app/media-upload/</strong>, then press Enter. Do not share the link or token. Sign in to Netlify team protection if asked, then reopen the fresh email link and repeat. Request a new email if expired; recovery emails are limited to one every 15 minutes.</p></details>
 <form id="upload-invite" class="upload-auth" hidden><h2>Make yourself at home</h2><p>Choose a password to accept your invitation.</p><label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" required></label><label>Confirm new password<input type="password" name="passwordConfirm" autocomplete="new-password" minlength="12" required></label><button class="button" type="submit">Accept invitation</button></form>
 <div class="upload-tools"><h2>One batch, one story</h2><button id="upload-logout" type="button" ${mode === "ready" || mode === "forbidden" ? "" : "hidden"}>Sign out</button></div>
 <form id="upload-batch"><fieldset id="upload-fields" ${mode === "ready" ? "" : "disabled"}><legend class="upload-sr">Batch photos and details</legend><div class="upload-columns"><div class="upload-details"><h3>Set the scene</h3><p>Optional links and credit apply to each photo in this batch.</p>${["events", "artists", "posts"].map((kind) => `<label>${kind[0].toUpperCase() + kind.slice(1)}<select name="${kind}" multiple size="4" aria-describedby="upload-selection-help"></select></label>`).join("")}<p id="upload-selection-help" class="upload-hint">Choose any related items; leave blank if none apply. On desktop, use Ctrl or Command to select more than one.</p><label>Photo credit<input name="credit" maxlength="500" placeholder="Photographer or collective" autocomplete="off"></label></div>
 <div class="upload-files"><h3>Drop your photos here</h3><div id="upload-drop" class="upload-drop"><p>JPEG, PNG or WebP</p><p>Up to 3 MB each. Original proportions, no resizing.</p><label class="button upload-picker" for="upload-photos">Choose photos</label><input id="upload-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Choose photos" aria-describedby="upload-file-help"></div><p id="upload-file-help" class="upload-hint">Use the file picker or drop files in this area. Photos transfer one at a time; a failed photo won't stop the batch.</p><ul id="upload-queue" class="upload-queue" aria-label="Selected photos"></ul><button class="button" type="submit" id="upload-start" disabled>Save Drafts</button><p class="upload-hint">Nothing is published from this screen.</p></div></div></fieldset></form><p id="upload-summary" role="status" aria-live="polite"></p></div></section><script type="module" src="/media-upload.js"></script>`,
    version,
  );
}

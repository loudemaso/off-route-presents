import { layout } from "./render.mjs";
export function renderAccountPage({ reset = false, version = "test" } = {}) {
  return layout(
    reset ? "/reset-password/" : "/sign-in/",
    reset ? "Reset password" : "Sign in",
    `<section class="intro"><div class="wrap"><p class="kicker">Private workspace</p><h1>${reset ? "Reset your password" : "Welcome back"}</h1></div></section><section class="paper block upload-workspace"><div class="wrap" data-account-page="${reset ? "reset" : "signin"}"><p id="upload-notice" role="status" aria-live="polite">${reset ? "Open your recovery link to choose a new password." : "Sign in with your invited website account."}</p>
 ${reset ? "" : `<form id="upload-signin" class="upload-auth" ><h2>Your account</h2><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button class="button" type="submit">Sign in</button></form>`}
 ${reset ? '<p id="reset-request-link"><a href="/sign-in/#forgot-password">Request a fresh recovery link</a></p>' : `<details class="upload-auth" id="upload-recovery-help"><summary id="forgot-password">Forgot password?</summary><form id="upload-recovery"><label>Account email<input name="email" type="email" autocomplete="username" required></label><button class="button" type="submit">Send reset email</button><p id="upload-recovery-status" role="status" aria-live="polite"></p></form><p class="upload-hint">If the email opens the public homepage, keep the recovery fragment in your own address bar and replace only the address before # with <strong>https://feature-gallery--off-route-presents.netlify.app/reset-password/</strong>, then press Enter. Do not share the link or token. Sign in to Netlify team protection if asked, then reopen the fresh email link and repeat. Request a new email if expired; recovery emails are limited to one every 15 minutes.</p></details>`}
 <form id="upload-invite" class="upload-auth" hidden><h2>Make yourself at home</h2><p>Choose a password to accept your invitation.</p><label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" required></label><label>Confirm new password<input type="password" name="passwordConfirm" autocomplete="new-password" minlength="12" required></label><button class="button" type="submit">Accept invitation</button></form>

<p>${reset ? '<a href="/sign-in/">Back to sign in</a> · ' : ""}<a href="/media-upload/">Media upload</a></p></div></section><script type="module" src="/account.js"></script>`,
    version,
  );
}

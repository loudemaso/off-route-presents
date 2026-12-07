import { accountLandingTarget } from "./media-upload-account.mjs";
import { getUser, logout, onAuthChange } from "@netlify/identity";
const callbackTarget = accountLandingTarget(window.location.href);
if (callbackTarget) window.location.replace(callbackTarget);
const banner = callbackTarget ? null : document.querySelector("#account-banner");
if (banner) {
  const identity = document.querySelector("#account-identity"), button = document.querySelector("#account-logout"), status = document.querySelector("#account-status");
  let revision = 0, signingOut = false;
  function hide() { banner.hidden = true; identity.textContent = ""; status.textContent = ""; }
  async function sync() {
    if (signingOut) return;
    const current = ++revision;
    try {
      const user = await getUser();
      if (current !== revision) return;
      if (!user?.id) { hide(); return; }
      // getUser may return cached profile data. Confirm the website session with
      // Identity before showing it; never use the outer Netlify team account.
      const cookie = document.cookie.match(/(?:^|; )nf_jwt=([^;]*)/);
      if (!cookie) { hide(); return; }
      const response = await fetch("/.netlify/identity/user", { credentials: "same-origin", cache: "no-store", headers: { Authorization: "Bearer " + decodeURIComponent(cookie[1]) } });
      if (!response.ok) throw Error("Session unavailable");
      const verified = await response.json();
      if (current !== revision) return;
      if (verified.id !== user.id) { hide(); return; }
      const label = verified.user_metadata?.full_name || verified.user_metadata?.name || verified.email;
      if (typeof label !== "string" || !label.trim()) { hide(); return; }
      identity.textContent = "Signed in as " + label;
      banner.hidden = false;
    } catch { if (current === revision) hide(); }
  }
  button.addEventListener("click", async () => {
    if (signingOut) return;
    window.dispatchEvent(new Event("website-session-ended"));
    signingOut = true; ++revision; button.disabled = true; status.textContent = "";
    try {
      await logout(); hide();
      document.querySelector(".header-brand")?.focus();
    } catch { status.textContent = "Sign out did not finish. Please try again."; }
    finally { signingOut = false; button.disabled = false; }
  });
  onAuthChange((event) => {
    if (event === "logout") { window.dispatchEvent(new Event("website-session-ended")); ++revision; hide(); }
    else void sync();
  });
  window.addEventListener("pageshow", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("storage", sync);
  sync();
}

// Exact, canonical production callback. No redirect/next parameter is accepted.
export const ACCOUNT_CALLBACK =
  "https://off-route-presents.netlify.app/reset-password/";
export const DEV_ORIGIN = "https://dev--off-route-presents.netlify.app";
export function allowedAccountPage(href) {
  try {
    const url = new URL(href);
    // Next serves both spellings. Normalize only these two exact account routes.
    if (url.pathname === "/sign-in" || url.pathname === "/reset-password")
      url.pathname += "/";
    return (
      [
        DEV_ORIGIN + "/sign-in/",
        DEV_ORIGIN + "/reset-password/",
        "https://www.offroutepresents.com/sign-in/",
        "https://www.offroutepresents.com/reset-password/",
        ACCOUNT_CALLBACK,
        ACCOUNT_CALLBACK.replace("/reset-password/", "/sign-in/"),
        "https://feature-gallery--off-route-presents.netlify.app/reset-password/",
        "https://feature-gallery--off-route-presents.netlify.app/sign-in/",
      ].includes(url.origin + url.pathname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export async function processAccountCallback(sdk, href) {
  if (!allowedAccountPage(href))
    throw Error(
      "Use the main website account address for account actions.",
    );
  return sdk.handleAuthCallback();
}
export async function requestAccountRecovery(sdk, email, href) {
  if (!allowedAccountPage(href))
    throw Error(
      "Use the main website account address for account actions.",
    );
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  )
    throw Error("Enter your account email.");
  // Official SDK has no redirect argument. Do not invent a redirect_to parameter or forward a token.
  await sdk.requestPasswordRecovery(email.trim());
}
export async function completeAccountPassword(sdk, callback, password) {
  if (typeof password !== "string" || password.length < 12)
    throw Error("Choose a password with at least 12 characters.");
  if (callback?.type === "recovery" && callback.user?.id)
    return sdk.updateUser({ password });
  if (callback?.type === "invite" && callback.token)
    return sdk.acceptInvite(callback.token, password);
  throw Error("Open a fresh recovery or invitation link first.");
}

// SDK browser errors wrap GoTrue's HTTP error in cause. Never display its body:
// it may contain provider details, HTML from site protection, or account data.
export function accountFailureMessage(error, action) {
  let http = error;
  for (let n = 0; n < 4 && http && !Number.isInteger(http.status); n++) http = http.cause;
  if (http?.status === 429 && action === "recovery")
    return "Netlify is rate-limiting account requests. No reset email was sent by this request. Wait at least 15 minutes after the last request before trying once more. If it persists, ask the site owner to check Netlify Identity.";
  if (http?.status === 401 && http.name === "TextHTTPError")
    return "Netlify returned a non-Identity access denial. " + (action === "password" ? "Your password was not confirmed saved. " : "The account action did not finish. ") + "Reload the main website and try once more. If it persists, ask the site owner to check Netlify Identity access.";
  if (action === "password")
    return "Your password was not saved. The account session may have expired or Netlify rejected the update. Open a fresh recovery link and try again; do not assume the new password is active.";
  if (action === "recovery")
    return "Recovery could not be requested. Check your email and use the main website address. If this persists, ask the site owner to check Netlify Identity.";
  return "Sign in did not finish. Check your invited account details or ask the site owner.";
}

// Default Identity emails land on the homepage. Move recognized fragments only
// to fixed same-origin account routes; never send them in a query or persist them.
export function accountLandingTarget(href) {
  let url;
  try { url = new URL(href); } catch { return null; }
  if (![new URL(ACCOUNT_CALLBACK).origin, "https://www.offroutepresents.com", DEV_ORIGIN].includes(url.origin) || url.pathname !== "/" || url.username || url.password) return null;
  const hash = new URLSearchParams(url.hash.slice(1));
  const password = hash.has("recovery_token") || hash.has("invite_token");
  const account = hash.has("confirmation_token") || hash.has("email_change_token") || hash.has("access_token");
  if (!password && !account) return null;
  return (password ? "/reset-password/" : "/sign-in/") + url.hash;
}

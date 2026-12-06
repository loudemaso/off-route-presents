// Exact, stable branch callback. No redirect/next parameter is accepted.
export const ACCOUNT_CALLBACK =
  "https://feature-gallery--off-route-presents.netlify.app/reset-password/";
export function allowedAccountPage(href) {
  try {
    const url = new URL(href);
    return (
      [
        ACCOUNT_CALLBACK,
        ACCOUNT_CALLBACK.replace("/reset-password/", "/sign-in/"),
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
      "Use the protected branch account address for account actions.",
    );
  return sdk.handleAuthCallback();
}
export async function requestAccountRecovery(sdk, email, href) {
  if (!allowedAccountPage(href))
    throw Error(
      "Use the protected branch account address for account actions.",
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

// Fixed project Identity authority: never derive this host from a request,
// forwarded header, token issuer or user-supplied URL. This is read-only auth.
export const IDENTITY_AUTHORITY = "https://off-route-presents.netlify.app/.netlify/identity/user";
export async function websiteUser(_context, request, fetchImpl = fetch) {
  const values = (request?.headers.get("cookie") || "").split(";").map(value => value.trim()).filter(value => value.startsWith("nf_jwt="));
  if (values.length !== 1) return null;
  let token, claims;
  try {
    token = decodeURIComponent(values[0].slice(7));
    if (token.length > 16000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
    claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    // Claims are rejection checks only. The project's Identity service verifies
    // signature, issuer/audience and revocation before we accept an identity.
    if (!Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) return null;
  } catch { return null; }
  try {
    const response = await fetchImpl(IDENTITY_AUTHORITY, {
      headers: { Authorization: "Bearer " + token }, cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    if (typeof user?.id !== "string" || !user.id || user.id !== claims.sub) return null;
    return { id: user.id,
      email: typeof user.email === "string" ? user.email.toLowerCase() : "",
      confirmed: Boolean(user.confirmed_at || user.email_confirmed_at),
      roles: Array.isArray(user.app_metadata?.roles) ? user.app_metadata.roles : [],
      expiresAt: new Date(claims.exp * 1000) };
  } catch { return null; }
}

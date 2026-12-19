import { environments } from "../environments.mjs";
export const environment =
  process.env.SITE_MODE === "live" ? environments.live : environments.dev;
export const local = process.env.APP_DEPLOY === "local";
export function sameSite(req: Request) {
  const origin = (local ? "http://" : "https://") + req.headers.get("host");
  const allowed = local
    ? [
        "http://localhost:3144",
        "http://127.0.0.1:3144",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
      ]
    : environment.origins;
  return (
    allowed.includes(origin) &&
    req.headers.get("origin") === origin &&
    req.headers.get("sec-fetch-site") !== "cross-site"
  );
}
export function checkStorage() {
  if (
    !process.env.APP_DEPLOY ||
    (local && process.env.NETLIFY) ||
    (process.env.CONTEXT &&
      !local &&
      process.env.CONTEXT !== environment.context &&
      !(
        environment === environments.dev &&
        process.env.CONTEXT === "deploy-preview"
      ))
  )
    throw Error("Unexpected storage environment");
}

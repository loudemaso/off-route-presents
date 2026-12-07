import { deployment } from "../../generated/deployment.mjs";
import { assetVersion } from "../../generated/assets.mjs";
import { accountTools, privateHeaders } from "../../media-upload-service.mjs";
import { renderAccountPage } from "../../account-page.mjs";
export function createAccountPage({ build = deployment } = {}) {
  return async (request, context) => {
    if (!accountTools(context, build))
      return new Response("Page not found", {
        status: 404,
        headers: privateHeaders,
      });
    const path = new URL(request.url).pathname;
    if (
      ![
        "/sign-in",
        "/sign-in/",
        "/reset-password",
        "/reset-password/",
      ].includes(path)
    )
      return new Response("Page not found", {
        status: 404,
        headers: privateHeaders,
      });
    const headers = {
      ...privateHeaders,
      ...(build.commit ? { "X-Intake-Commit": build.commit } : {}),
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    };

    return new Response(
      request.method === "HEAD"
        ? null
        : renderAccountPage({
            reset: path.startsWith("/reset-password"),
            version: assetVersion,
          }),
      { headers },
    );
  };
}
export default createAccountPage();
export const config = {
  path: ["/sign-in", "/sign-in/", "/reset-password", "/reset-password/"],
  method: ["GET", "HEAD"],
};

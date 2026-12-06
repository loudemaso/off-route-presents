import { deployment } from "../../generated/deployment.mjs";
import { getUser } from "@netlify/identity";
import { renderUploadPage } from "../../media-upload-page.mjs";
import {
  intakeConfig,
  previewOnly,
  privateHeaders,
} from "../../media-upload-service.mjs";
import { assetVersion } from "../../generated/assets.mjs";
export function createUploadPage({
  env = process.env,
  build = deployment,
  identity = getUser,
} = {}) {
  return async (request, context) => {
    if (!previewOnly(context, build))
      return new Response("Page not found", {
        status: 404,
        headers: privateHeaders,
      });
    let mode = "setup";
    const settings = intakeConfig(env);
    if (settings)
      try {
        const user = await identity();
        mode = !user?.id
          ? "signin"
          : Array.isArray(user.roles) && user.roles.includes("uploader")
            ? "ready"
            : "forbidden";
      } catch {}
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
        : renderUploadPage({
            mode,
            version: assetVersion,
            destination:
              settings?.mode === "isolated-test" ? "isolated Media" : "Media",
          }),
      { status: 200, headers },
    );
  };
}
export default createUploadPage();
export const config = {
  path: ["/media-upload", "/media-upload/"],
  method: ["GET", "HEAD"],
};

import { devSite, sharedEditing } from "../../preview-config";
import { DEV_ORIGIN } from "../../../media-upload-account.mjs";
import { fieldAccount } from "../../content/access";
import { sharedFields, reply } from "../../content/service";
import { fields, pictureLimit, validKey } from "../../fields";
import { publicFields } from "../../content/public-fields";

export async function GET(req: Request) {
  if (!sharedEditing) return new Response(null, { status: 404 });
  const params = new URL(req.url).searchParams;
  try {
    if (!params.size) return reply({ values: await publicFields() });
    const key = params.get("key"),
      src = params.get("src");
    if (
      !validKey(key) ||
      fields[key].kind !== "picture" ||
      !src ||
      !/^media:[a-f0-9]{64}$/.test(src)
    )
      return reply({ error: "Not found" }, 404);
    // sharedFields verifies this exact object is still attached to this public field.
    return await sharedFields({ action: "media", key, src }, "editor");
  } catch {
    return reply({ error: "Content temporarily unavailable" }, 503);
  }
}
export async function POST(req: Request) {
  if (!sharedEditing) return new Response(null, { status: 404 });
  // Next may normalize loopback or use the adapter's internal hostname.
  // Check the browser against the public host, never a forwarded origin.
  const host = req.headers.get("host");
  const allowed =
    process.env.LAB_DEPLOY === "local"
      ? ["127.0.0.1:3144", "localhost:3144"]
      : devSite
        ? [new URL(DEV_ORIGIN).host]
        : ["www.offroutepresents.com", "off-route-presents.netlify.app"];
  const origin =
    (process.env.LAB_DEPLOY === "local" ? "http://" : "https://") + host;
  if (
    !host ||
    !allowed.includes(host) ||
    req.headers.get("origin") !== origin ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply({ error: "Invalid request" }, 403);
  const account = await fieldAccount(req);
  if (!account?.role)
    return reply(
      { error: "Sign in with editing access." },
      account ? 403 : 401,
    );
  const raw = await req.text();
  if (raw.length > pictureLimit + 2000)
    return reply({ error: "Too long" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }
  if (
    !body ||
    !["read", "save", "lock"].includes(String(body.action)) ||
    (raw.length > 16000 &&
      !(
        body.action === "save" &&
        validKey(body.key) &&
        fields[body.key].kind === "picture"
      ))
  )
    return reply({ error: "Invalid operation" }, 400);
  try {
    return await sharedFields(body, account.role);
  } catch (error) {
    console.error(
      "Field operation unavailable",
      error instanceof Error ? error.name : "unknown",
    );
    return reply({ error: "Site content unavailable. Please try again." }, 503);
  }
}

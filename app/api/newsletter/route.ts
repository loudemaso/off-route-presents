import { environment, sameSite } from "../../environment";
import { appStore } from "../../content/blobs";
// Non-subscribing destination for the same URL-encoded form. Store only the latest receipt.
export async function POST(req: Request) {
  const form = environment.newsletter;
  if (form.path !== "/api/newsletter")
    return new Response(null, { status: 404 });
  if (
    !sameSite(req) ||
    req.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return new Response(null, { status: 403 });
  const raw = await req.text();
  const data = new URLSearchParams(raw),
    email = data.get("email") || "";
  if (
    raw.length > 2048 ||
    data.get("form-name") !== form.name ||
    data.get("bot-field") !== "" ||
    email.length > 254 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
  )
    return new Response(null, { status: 400 });
  const store = appStore(form.name);
  await store.setJSON("last-submission", {
    receivedAt: new Date().toISOString(),
  });
  return new Response(null, { status: 204 });
}

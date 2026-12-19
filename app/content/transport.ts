export type Session = { admin: boolean };
export async function post(data: object) {
  const r = await fetch("/api/fields", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (r.status === 401)
    window.dispatchEvent(new Event("website-session-ended"));
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("Site unavailable. Reload to reconnect.");
  return r.json();
}

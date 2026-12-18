import type { Access } from "../fields";
import { workspaceKey as storageKey } from "../preview-config";
export type Session = Access & { editor?: string; admin: boolean };
export function request(data: object, signal?: AbortSignal) {
  return fetch("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
}
export async function post(data: object) {
  const r = await request(data);
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("Preview unavailable. Reload to reconnect.");
  return { ...(await r.json()), status: r.status };
}
export function credentials(): Access | null {
  const saved = localStorage.getItem(storageKey);
  return saved ? JSON.parse(saved) : null;
}
export async function createWorkspace(): Promise<Session> {
  const r = await post({ action: "create", keys: [] });
  if (r.error) throw Error(r.error);
  const access = { id: r.id, token: r.token };
  localStorage.setItem(storageKey, JSON.stringify(access));
  return { ...access, admin: true, editor: r.editor };
}
export function forgetExpired() {
  localStorage.removeItem(storageKey);
}

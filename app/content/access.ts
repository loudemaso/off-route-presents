import { websiteUser } from "../../website-session.mjs";

export async function fieldAccount(request: Request) {
  const user = await websiteUser(null, request);
  if (!user) return null;
  const has = (role: string) => user.roles.includes(role);
  // Only the fixed Identity authority can assert email and app roles.
  // Display names and user_metadata are user controlled.
  const admin =
    has("admin") ||
    (user.confirmed &&
      !!user.email &&
      user.email ===
        process.env.OFF_ROUTE_FIELD_ADMIN_EMAIL?.trim().toLowerCase());
  const editor =
    has("editor") ||
    (user.confirmed && user.email === "brie@offroutepresents.com");
  const role: "admin" | "editor" | null =
    process.env.OFF_ROUTE_DISABLE_EDITS === "1"
      ? null
      : admin
        ? "admin"
        : editor
          ? "editor"
          : null;
  return { role, expiresAt: user.expiresAt.getTime(), id: user.id } as const;
}

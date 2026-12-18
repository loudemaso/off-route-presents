import { websitePermissions, websiteUser } from "../../website-session.mjs";
export async function fieldAccount(request: Request) {
  const user = await websiteUser(null, request);
  if (!user) return null;
  const { role, upload } = websitePermissions(user);
  return {
    role: role as "admin" | "editor" | null,
    upload,
    expiresAt: user.expiresAt.getTime(),
    id: user.id,
  };
}

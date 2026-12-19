import { sharedEditing } from "../../preview-config";
import { fieldAccount } from "../../content/access";
export async function GET(request: Request) {
  const account = sharedEditing ? await fieldAccount(request) : null;
  return Response.json(account ?? {}, {
    status: account ? 200 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}

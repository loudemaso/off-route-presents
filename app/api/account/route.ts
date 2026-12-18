import { fieldAccount } from "../../content/access";
export async function GET(request: Request) {
  const account =
    process.env.SITE_MODE === "live" ? await fieldAccount(request) : null;
  return Response.json(account ?? {}, {
    status: account ? 200 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}

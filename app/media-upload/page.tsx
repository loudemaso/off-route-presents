import { headers } from "next/headers";
import { websiteUser } from "../../website-session.mjs";
import Upload from "./upload";
export const metadata = {
  robots: { index: false, follow: false },
  title: "Media upload | Off Route Presents",
};
export default async function Page() {
  const user = await websiteUser(null, { headers: await headers() });
  return (
    <main id="main">
      <Upload signedIn={!!user} />
    </main>
  );
}

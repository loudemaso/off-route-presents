import { headers } from "next/headers";
import { websitePermissions, websiteUser } from "../../website-session.mjs";
import Upload from "./upload";
export const metadata = {
  robots: { index: false, follow: false },
  title: "Media upload | Off Route Presents",
};
export default async function Page() {
  const user = await websiteUser(null, { headers: await headers() });
  return (
    <main id="main">
      {user && !websitePermissions(user).upload ? (
        <section className="paper block upload-workspace">
          <div className="wrap">
            <h1>Media Upload</h1>
            <p>This account does not have upload access.</p>
            <a href="/sign-in/">Manage sign-in</a>
          </div>
        </section>
      ) : (
        <Upload signedIn={!!user} />
      )}
    </main>
  );
}

import { connection } from "next/server";
import { publicFields } from "./content/public-fields";
import { live, sharedEditing } from "./preview-config";
import "./lab.css";
import { contentService } from "./content/service";
import Editor from "./site-frame";
import { Editable } from "./site-field";
import { AccountProvider } from "./identity";
import Header from "./header";
export const viewport = { themeColor: "#10241c" };
export const metadata = {
  title: "Off Route Presents",
  robots: live ? undefined : { index: false, follow: false },
  icons: {
    icon: [16, 32, 64].map((s) => ({
      url: "/off-route-" + s + ".png",
      sizes: s + "x" + s,
      type: "image/png",
    })),
  },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const values = sharedEditing
    ? await publicFields().catch((error) => {
        console.error(
          "Public field read unavailable, using registered copy",
          error instanceof Error ? error.name : "unknown",
        );
        return {};
      })
    : {};
  const footer = contentService.component("global.footer");
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/Resources/Type/figtree.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/Resources/Type/shrikhand.ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <AccountProvider>
          <Header />
          <Editor values={values}>
            {children}
            <footer data-component={footer.id}>
              <div className="wrap foot">
                <Editable field={footer.keys.brandLogo} />
                <Editable field={footer.keys.brandTagline} as="p" />
                <div className="foot-contact">
                  <div>
                    <Editable field={footer.keys.contactTitle} as="strong" />
                    <Editable field={footer.keys.contactEmail} />
                  </div>
                  <div>
                    <Editable field={footer.keys.socialTitle} as="strong" />
                    <Editable
                      field={footer.keys.socialInstagram}
                      className="instagram"
                    />
                  </div>
                </div>
              </div>
            </footer>
          </Editor>
        </AccountProvider>
      </body>
    </html>
  );
}

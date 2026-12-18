import "./lab.css";
import Editor, { Editable } from "./editor";
import { AccountProvider } from "./identity";
import Header from "./header";
export const viewport = { themeColor: "#10241c" };
export const metadata = {
  title: "Off Route Presents",
  robots: { index: false, follow: false },
  icons: {
    icon: [16, 32, 64].map((s) => ({
      url: "/off-route-" + s + ".png",
      sizes: s + "x" + s,
      type: "image/png",
    })),
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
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
          <Editor>
            {children}
            <footer>
              <div className="wrap foot">
                <Editable field="footer.brand.logo" />
                <Editable field="footer.brand.tagline" as="p" />
                <div className="foot-contact">
                  <div>
                    <Editable field="footer.contact.title" as="strong" />
                    <Editable field="footer.contact.email" />
                  </div>
                  <div>
                    <Editable field="footer.social.title" as="strong" />
                    <Editable
                      field="footer.social.instagram"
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

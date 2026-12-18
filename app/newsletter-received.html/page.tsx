export const metadata = {
  robots: { index: false, follow: false },
  title: "Thanks for signing up | Off Route Presents",
};
import { Editable } from "../site-field";
export default function Receipt() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <Editable as="h1" field="receipt.hero.title" />
          <p>
            <Editable field="receipt.hero.body" />{" "}
            <Editable field="receipt.hero.home" />
          </p>
        </div>
      </section>
    </main>
  );
}

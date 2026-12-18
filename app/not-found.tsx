export const metadata = { title: "Page not found | Off Route Presents" };
import { Editable } from "./site-field";
import { fields } from "./fields";
export default function Missing() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <Editable as="h1" field="missing.hero.title">
            {fields["missing.hero.title"].value}
          </Editable>
          <p>
            <Editable field="missing.hero.body">
              {fields["missing.hero.body"].value}
            </Editable>
          </p>
          <Editable className="button" field="missing.hero.link" />
        </div>
      </section>
    </main>
  );
}

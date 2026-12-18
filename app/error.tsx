"use client";
import { Editable } from "./editor";
export default function ErrorPage() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <Editable as="h1" field="error.hero.title" />
          <p>
            <Editable field="error.hero.body" />
          </p>
          <Editable className="button" field="error.hero.link" />
        </div>
      </section>
    </main>
  );
}

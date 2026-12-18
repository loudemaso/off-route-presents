"use client";
import { Editable } from "./field-slot";
export default function ErrorPage() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <Editable as="h1" field="error.hero.title" />
          <p>
            <Editable field="error.hero.body" />
          </p>
          <Editable className="button" kind="link" field="error.hero.link" />
        </div>
      </section>
    </main>
  );
}

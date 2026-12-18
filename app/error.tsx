"use client";
export default function ErrorPage() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <h1>We’ll be back soon</h1>
          <p>We can’t load the site right now. Please try again shortly.</p>
          <a className="button" href="/contact/">
            Contact Off Route
          </a>
        </div>
      </section>
    </main>
  );
}

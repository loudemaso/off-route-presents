export const metadata = { title: "Page not found | Off Route Presents" };
export default function Missing() {
  return (
    <main id="main">
      <section className="intro">
        <div className="wrap">
          <h1>Lost the trail?</h1>
          <p>
            We couldn’t find that page. Check the address or head back to the
            shows.
          </p>
          <a className="button" href="/events/">
            Explore events
          </a>
        </div>
      </section>
    </main>
  );
}

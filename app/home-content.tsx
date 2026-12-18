import { Anchor } from "./ui";
export function Portrait() {
  return (
    <figure className="instant-print">
      <span className="print-window">
        <img
          src="/Resources/Brand/brie-founder-portrait.jpg"
          width="473"
          height="606"
          alt="Brie, founder of Off Route Presents"
          loading="lazy"
          decoding="async"
        />
      </span>
      <figcaption>
        <svg
          viewBox="0 0 125 48"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <g strokeWidth="3.3">
            <path d="M15 10Q13 22 9 37M5 15C10 5 39 0 36 11C35 16 20 22 14 23C44 15 37 32 19 37C11 40 4 40 5 36" />
            <path d="M39 36L44 19Q42 25 42 29Q50 15 57 19M61 21C59 28 54 39 64 34L71 30C85 26 86 16 78 19C72 21 65 36 75 36Q83 36 91 28" />
            <path d="M64 11l1-2M16 45Q49 39 86 41" strokeWidth="2.6" />
            <path
              d="M107 34C105 28 93 18 100 15Q105 12 108 21C116 5 128 13 107 34Z"
              strokeWidth="2.5"
            />
          </g>
        </svg>
      </figcaption>
    </figure>
  );
}
export function Collaborators() {
  return (
    <div className="collaborators">
      <article>
        <figure>
          <img
            src="/Resources/Brand/megan-hamilton-live.jpg"
            width="1024"
            height="682"
            alt="Megan Hamilton performing behind the decks with one arm raised"
            loading="lazy"
            decoding="async"
          />
          <figcaption>Photo by Brittany Teuber</figcaption>
        </figure>
        <h3>Megan Hamilton</h3>
        <strong>Graphic Design &amp; Creative Branding</strong>
        <p>
          Megan helps shape Off Route’s visual identity through branding, show
          artwork and artist merchandise.
        </p>
        <div>
          <Anchor href="mailto:igloostudiosllc@gmail.com">Email Megan</Anchor>
          <Anchor href="https://www.instagram.com/meganfknhamilton/">
            Instagram
          </Anchor>
        </div>
      </article>
      <article>
        <img
          src="/Resources/Brand/lou-demaso.webp"
          width="800"
          height="800"
          alt="Lou DeMaso"
          loading="lazy"
          decoding="async"
        />
        <h3>Lou DeMaso</h3>
        <strong>Website Design &amp; Development</strong>
        <p>
          Lou designed and developed the Off Route Presents website and also
          works in live music photography.
        </p>
        <div>
          <Anchor href="mailto:loudemaso@gmail.com">Email Lou</Anchor>
          <Anchor href="https://louisdemaso.com/home/">Website</Anchor>
        </div>
      </article>
      <article>
        <img
          src="/Resources/Brand/jacob-butler.jpg"
          width="638"
          height="359"
          alt="Jacob Butler"
          loading="lazy"
          decoding="async"
        />
        <h3>Jacob Butler</h3>
        <strong>Lighting, Visuals &amp; Live Production</strong>
        <p>
          Beyond his work as Butl3r, Jacob brings live music experiences to life
          through lighting design, VJ performances and livestream production.
        </p>
        <div>
          <Anchor href="mailto:tubularld@gmail.com">Email Tubular LD</Anchor>
          <Anchor href="mailto:ktdacharitystream@gmail.com">
            Email Keep The Dream Alive
          </Anchor>
          <Anchor href="https://butl3rmusic.com/">Website</Anchor>
          <Anchor href="https://www.instagram.com/th3.butl3r/">
            Instagram
          </Anchor>
        </div>
      </article>
    </div>
  );
}

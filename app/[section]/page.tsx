import { notFound } from "next/navigation";
import { catalog, meta } from "../catalog";
import { Editable } from "../site-field";
import { Events, Artists, Posts } from "../collections";

import Gallery from "../gallery";
export const dynamic = "force-dynamic";
const titles = {
  events: "Events",
  artists: "Artists",
  posts: "Posts",
  gallery: "Gallery",
  merch: "Merch",
  contact: "About and contact",
};
type Props = { params: Promise<{ section: string }> };
async function sectionOf({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(titles, section)) notFound();
  return section as keyof typeof titles;
}
export async function generateMetadata(props: Props) {
  const k = await sectionOf(props);
  return meta("/" + k + "/", titles[k]);
}
export default async function Page(props: Props) {
  const k = await sectionOf(props);
  if (k === "contact")
    return (
      <main id="main">
        <section className="intro">
          <div className="wrap">
            <Editable as="h1" field="contact.hero.title" />
            <p>
              <Editable field="contact.hero.prompt" />{" "}
              <Editable className="contact-email" field="contact.hero.email" />
              <br />
              <span className="contact-social">
                <Editable field="contact.hero.message" />{" "}
                <Editable
                  field="contact.hero.instagram"
                  className="instagram"
                />
              </span>
            </p>
          </div>
        </section>
      </main>
    );
  const heading = (
    <section className="intro">
      <div className="wrap">
        <Editable as="h1" field={`${k}.hero.title`} />
      </div>
    </section>
  );
  if (k === "merch")
    return (
      <main id="main">
        {heading}
        <section className="paper block">
          <div className="wrap">
            <Editable as="p" field="merch.hero.description" />
          </div>
        </section>
      </main>
    );
  const Collection = {
    events: Events,
    artists: Artists,
    posts: Posts,
    gallery: Gallery,
  }[k];
  return (
    <main id="main">
      {heading}
      <Collection c={await catalog(k)} />
    </main>
  );
}

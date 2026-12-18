import { notFound } from "next/navigation";
import { catalog, meta } from "../catalog";
import Editor, { Editable } from "../editor";
import { Events, Artists, Posts } from "../collections";
import { email, Instagram } from "../ui";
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
      <Editor>
        <section className="intro">
          <div className="wrap">
            <Editable as="h1" field="contact.hero.title" />
            <p>
              Questions or ideas? Email Brie at{" "}
              <a className="contact-email" href={"mailto:" + email}>
                {email}
              </a>
              <br />
              <Instagram variant="contact" />
            </p>
          </div>
        </section>
      </Editor>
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
      <Editor>
        {heading}
        <section className="paper block">
          <div className="wrap">
            <Editable as="p" field="merch.hero.description" />
          </div>
        </section>
      </Editor>
    );
  const Collection = {
    events: Events,
    artists: Artists,
    posts: Posts,
    gallery: Gallery,
  }[k];
  return (
    <Editor>
      {heading}
      <Collection c={await catalog()} />
    </Editor>
  );
}

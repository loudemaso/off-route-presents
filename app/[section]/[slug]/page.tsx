import { notFound } from "next/navigation";
import { catalog, detail, meta, slugOK } from "../../catalog";
import Editor from "../../editor";
import Detail from "../../details";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ section: string; slug: string }> };
async function find({ params }: Props) {
  const { section, slug } = await params;
  if (
    (section !== "artists" && section !== "events" && section !== "posts") ||
    !slugOK.test(slug)
  )
    notFound();
  const c = await catalog();
  const lookup = <T extends { slug: string }>(rows: T[]) =>
    rows.find((x) => x.slug === slug) ?? notFound();
  switch (section) {
    case "artists":
      return { kind: section, item: lookup(c.artists), c } as const;
    case "posts":
      return { kind: section, item: lookup(c.posts), c } as const;
    case "events":
      return { kind: section, item: lookup(c.events), c } as const;
  }
}
export async function generateMetadata(props: Props) {
  const { item, kind } = await find(props);
  return meta(detail(kind, item), item.name, item);
}
export default async function Page(props: Props) {
  return (
    <Editor>
      <Detail {...await find(props)} />
    </Editor>
  );
}

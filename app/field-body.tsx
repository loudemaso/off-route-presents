"use client";
import { type ReactNode } from "react";
import type { Key, Appearance, LinkValue, PictureValue } from "./fields";
import { Anchor, InstagramIcon, Photo } from "./ui";
import { usePicture } from "./content/image";
export type FieldProps = {
  field: Key;
  className?: string;
  children?: ReactNode;
  as?: "h3" | "strong" | "span" | "em" | "p" | "h1" | "h2" | "div";
  id?: string;
};
export type Display = {
  kind: "plain" | "rich" | "link" | "picture" | "label";
  appearance?: Appearance;
};
function PictureBody({
  field,
  value,
  appearance,
}: {
  field: Key;
  value: string;
  appearance?: Appearance;
}) {
  const { src: source, alt, credit }: PictureValue = JSON.parse(value);
  const src = usePicture(field, source);
  const hero = appearance === "heroWordmark";
  if (hero || appearance === "wordmark") {
    const className = hero ? "hero-logo" : "logo";
    return source.startsWith("media:") || source.startsWith("data:") ? (
      <img className={className} src={src} alt={alt} />
    ) : (
      <Photo
        className={className}
        item={{ image: source, alt, imageWidth: 2048, imageHeight: 1713 }}
        widths={hero ? [320, 640, 960] : [100, 200, 300]}
        sizes={
          hero
            ? "(max-width: 700px) 65vw, 380px"
            : "(max-width: 760px) 80px, 100px"
        }
        eager={hero}
      />
    );
  }
  const image = <img src={src} alt={alt} loading="lazy" decoding="async" />;
  return appearance === "print" ? (
    <>
      {image}
      {credit && <span className="print-credit">{credit}</span>}
    </>
  ) : (
    <figure>
      {image}
      {credit && <figcaption>{credit}</figcaption>}
    </figure>
  );
}

export function FieldBody({
  field,
  as: Tag = "span",
  className,
  children,
  id,
  kind,
  appearance,
  original,
  value,
  editing,
}: FieldProps &
  Display & { original: string; value: string; editing: boolean }) {
  const link: LinkValue | null = kind === "link" ? JSON.parse(value) : null;
  return kind === "picture" ? (
    <PictureBody appearance={appearance} field={field} value={value} />
  ) : link ? (
    <Anchor
      href={editing ? undefined : link.url}
      className={className}
      inert={editing}
    >
      {className === "instagram" && <InstagramIcon />}
      {link.text}
    </Anchor>
  ) : kind === "rich" ? (
    <div
      className="formatted"
      inert={editing}
      id={id}
      dangerouslySetInnerHTML={{ __html: value }}
    />
  ) : (
    <Tag id={id} className={className}>
      {children && value === original ? children : value}
    </Tag>
  );
}

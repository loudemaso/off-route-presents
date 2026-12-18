import type { ComponentProps } from "react";
import { imageURL } from "../images.mjs";
import { SITE_ORIGIN, CONTENT_ORIGIN } from "../shared-catalog.mjs";

const host = new URL(CONTENT_ORIGIN).hostname;
const internal = [
  host,
  new URL(SITE_ORIGIN).hostname,
  new URL(SITE_ORIGIN).hostname.slice(4),
];
export function external(href: string) {
  let url: URL;
  try {
    url = new URL(href, SITE_ORIGIN);
  } catch {
    return false;
  }
  return (
    !!url &&
    ["https:", "http:"].includes(url.protocol) &&
    !internal.includes(url.hostname) &&
    !url.hostname.endsWith("--" + host)
  );
}
export function Anchor({ href = "", ...rest }: ComponentProps<"a">) {
  return (
    <a
      href={href}
      {...(external(href) ? { target: "_blank", rel: "noopener" } : {})}
      {...rest}
    />
  );
}
export function InstagramIcon() {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="2" y="2" width="20" height="20" rx="6" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="18" cy="6" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function Instagram() {
  return (
    <Anchor
      className="instagram"
      href="https://www.instagram.com/offroutepresents/"
      aria-label="Off Route Presents on Instagram"
    >
      <InstagramIcon />
    </Anchor>
  );
}
export function Photo({
  item,
  eager = false,
  priority = eager,
  widths = [320, 640, 960],
  sizes = "(max-width: 700px) 89vw, 420px",
  className,
}: {
  item: {
    image?: string;
    imageWidth?: number;
    imageHeight?: number;
    name?: string;
    alt?: string;
  };
  eager?: boolean;
  priority?: boolean;
  widths?: number[];
  sizes?: string;
  className?: string;
}) {
  if (!item.image) return null;
  const localAsset =
    process.env.LAB_DEPLOY === "local" && item.image.startsWith("/Resources/");
  const src = (w: number) => imageURL(item.image!, w).replaceAll("&amp;", "&");
  return (
    <img
      className={className}
      src={localAsset ? item.image : src(widths[1])}
      srcSet={
        localAsset
          ? undefined
          : widths.map((w) => src(w) + " " + w + "w").join(", ")
      }
      sizes={sizes}
      alt={item.alt || item.name || ""}
      width={item.imageWidth}
      height={item.imageHeight}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
    />
  );
}

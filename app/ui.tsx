import type { ComponentProps, ReactNode } from "react";
import { imageURL } from "../images.mjs";
import { SITE_ORIGIN, CONTENT_ORIGIN } from "../shared-catalog.mjs";
export const email = "brie@offroutepresents.com";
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
export function Instagram({
  variant = "icon",
}: {
  variant?: "icon" | "contact" | "footer";
}) {
  const contact = variant === "contact";
  return (
    <Anchor
      className="instagram"
      href="https://www.instagram.com/offroutepresents/"
      aria-label={
        contact
          ? "Or send us a DM on Instagram @offroutepresents"
          : "Off Route Presents on Instagram"
      }
    >
      {contact && <span>Or send us a DM</span>}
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
      {variant !== "icon" && "@offroutepresents"}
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
export function Logo({ hero = false }: { hero?: boolean }) {
  return (
    <Photo
      className={hero ? "hero-logo" : "logo"}
      item={{
        image: "/Resources/Brand/off-route-white-wordmark.png",
        alt: "Off Route Presents",
        imageWidth: 2048,
        imageHeight: 1713,
      }}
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
export function Footer() {
  return (
    <footer>
      <div className="wrap foot">
        <Logo />
        <p>
          Follow the music.
          <br />
          Find your people.
        </p>
        <div className="foot-contact">
          <div>
            <strong>Contact Off Route</strong>
            <a href={"mailto:" + email}>{email}</a>
          </div>
          <div>
            <strong>Follow Off Route</strong>
            <Instagram variant="footer" />
          </div>
        </div>
      </div>
    </footer>
  );
}
export function Intro({
  title,
  children,
  back,
}: {
  title: ReactNode;
  children?: ReactNode;
  back?: string;
}) {
  return (
    <section className="intro">
      <div className="wrap">
        {back && (
          <a className="back" href={"/" + back + "/"}>
            All {back}
          </a>
        )}
        {typeof title === "string" ? <h1>{title}</h1> : title}
        {children && <p>{children}</p>}
      </div>
    </section>
  );
}

"use client";
import { useLayoutEffect, useRef, useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Instagram } from "./ui";
import { AccountBanner } from "./identity";
const links = ["Events", "Artists", "Posts", "Gallery", "Merch", "Contact"];
export default function Header() {
  const path = usePathname();
  const [count, setCount] = useState(0),
    [open, setOpen] = useState(false),
    [ready, setReady] = useState(false);
  const bar = useRef<HTMLElement>(null),
    toggle = useRef<HTMLButtonElement>(null),
    head = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = head.current!,
      nav = bar.current!,
      button = toggle.current!;
    let last = 0,
      alive = true;
    function scroll() {
      const y = Math.max(
        0,
        Math.min(
          window.scrollY,
          document.documentElement.scrollHeight - window.innerHeight,
        ),
      );
      const pinned = y <= 8 || button.getAttribute("aria-expanded") === "true";
      header.classList.toggle("is-scrolled", y > 8);
      if (!pinned && Math.abs(y - last) < 4) return;
      header.classList.toggle("is-hidden", !pinned && y > last);
      last = y;
    }
    function escape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        button.getAttribute("aria-expanded") === "true"
      ) {
        setOpen(false);
        button.focus();
      }
    }
    function outside(e: PointerEvent) {
      if (!header.contains(e.target as Node)) setOpen(false);
    }
    function measure() {
      if (!alive) return;
      // Measure a detached copy at full width. React retains ownership of all live anchors.
      const mirror = nav.cloneNode(true) as HTMLElement;
      mirror.style.cssText =
        "position:absolute;visibility:hidden;width:max-content;max-width:none;pointer-events:none;top:0;left:0";
      const menu = mirror.querySelector("button")!;
      menu.hidden = false;
      const overflow = mirror.querySelector(".header-links")!;
      menu.before(...Array.from(overflow.children));
      overflow.remove();
      header.append(mirror);
      const gap = parseFloat(getComputedStyle(mirror).columnGap);
      const widths = Array.from(
        mirror.querySelectorAll("a"),
        (a) => a.getBoundingClientRect().width,
      );
      const available = nav.getBoundingClientRect().width;
      let used =
        widths.reduce((sum, x) => sum + x, 0) + gap * (widths.length - 1);
      if (used > available) {
        used += menu.getBoundingClientRect().width + gap;
        while (widths.length > 2 && used > available)
          used -= widths.pop()! + gap;
      }
      mirror.remove();
      const n = widths.length - 2;
      const focus = document.activeElement;
      const index =
        Array.from(nav.querySelectorAll("a")).indexOf(
          focus as HTMLAnchorElement,
        ) - 2;
      if (n === links.length) setOpen(false);
      setCount(n);
      if (index >= 0 || focus === button)
        requestAnimationFrame(() => {
          if (!alive) return;
          const anchors = nav.querySelectorAll("a");
          const target =
            index < 0
              ? button.hidden
                ? anchors[2]
                : button
              : index >= n && button.getAttribute("aria-expanded") !== "true"
                ? button
                : anchors[index + 2];
          target?.focus({ preventScroll: true });
        });
    }
    function restore() {
      setOpen(false);
      measure();
    }
    header.classList.add("menu-ready");
    setReady(true);
    measure();
    scroll();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    document.fonts.ready.then(measure);
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pageshow", restore);
    return () => {
      alive = false;
      observer.disconnect();
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  useEffect(() => {
    const story = document.querySelector(".brand-story");
    if (
      !story ||
      !window.IntersectionObserver ||
      !matchMedia("(prefers-reduced-motion: no-preference)").matches
    )
      return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.15) {
          story.classList.add("entered");
          obs.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    obs.observe(story);
    return () => obs.disconnect();
  }, [path]);
  const anchor = (name: string) => (
    <a
      key={name}
      href={"/" + name.toLowerCase() + "/"}
      aria-current={
        path.split("/")[1] === name.toLowerCase() ? "page" : undefined
      }
    >
      {name}
    </a>
  );
  return (
    <header
      ref={head}
      className={"masthead" + (ready ? " menu-ready" : "")}
      onFocus={(e) => e.currentTarget.classList.remove("is-hidden")}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      <AccountBanner />
      <nav className="wrap bar" aria-label="Main" ref={bar}>
        <Instagram />
        <a href="/" aria-current={path === "/" ? "page" : undefined}>
          Home
        </a>
        {links.slice(0, count).map(anchor)}
        <button
          ref={toggle}
          className="menu-toggle"
          type="button"
          aria-label="Navigation menu"
          aria-expanded={open}
          aria-controls="header-links"
          hidden={count === links.length}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true" />
        </button>
        <div className="header-links" id="header-links">
          {links.slice(count).map(anchor)}
        </div>
      </nav>
    </header>
  );
}

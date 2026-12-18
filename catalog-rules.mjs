// Shared by the Next site and the old renderer during transition. A timed
// Notion date retains the venue's offset. A named zone also handles DST.
export const localDefault = "America/Denver";
const offset = (value) => value?.match(/(?:[+-]\d\d:\d\d|Z)$/)?.[0];

export function venueZone(show) {
  const zone =
    show.timeZone || offset(show.start) || offset(show.doors) || localDefault;
  return zone === "Z" ? "UTC" : zone;
}

export const asDate = (value) =>
  new Date(value.length === 10 ? value + "T12:00:00Z" : value);
const calendar = (zone) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

// Date-only records are calendar dates. Never convert them through midnight.
export function dateParts(value, zone = localDefault) {
  const dateOnly = value.length === 10;
  const wallClock = !dateOnly && !offset(value);
  const timeZone = dateOnly || wallClock ? "UTC" : zone;
  const d = asDate(wallClock ? value + "Z" : value);
  const [year, , day] = calendar(timeZone).format(d).split("-");
  const format = (opts) => d.toLocaleDateString("en-US", { timeZone, ...opts });
  return {
    iso: dateOnly || wallClock ? value : d.toISOString(),
    year,
    day,
    short: format({ weekday: "short", month: "short" }),
    full: format({ dateStyle: "full" }),
  };
}

export function eventTime(show, value = show.start) {
  if (!value || value.length === 10) return "";
  const wallClock = !offset(value);
  const timeZone = wallClock ? "UTC" : venueZone(show);
  const time = asDate(wallClock ? value + "Z" : value).toLocaleTimeString(
    "en-US",
    { timeZone, timeStyle: "short" },
  );
  return time + " local";
}

export function eventPast(show, now = new Date()) {
  if (!show.start) return false;
  const zone = venueZone(show);
  const local = calendar(zone);
  const day = offset(show.start)
    ? local.format(asDate(show.start))
    : show.start.slice(0, 10);
  return day < local.format(now);
}

export function eventOrder(a, b) {
  return (
    Number(!a.start) - Number(!b.start) ||
    (a.start && b.start ? +asDate(a.start) - +asDate(b.start) : 0) ||
    a.name.localeCompare(b.name)
  );
}

export function ticketLabel(show, now = new Date()) {
  if (!show.ticket || eventPast(show, now)) return null;
  const s = show.ticketStatus?.trim().toLowerCase();
  if (["sold out", "cancelled", "canceled", "postponed"].includes(s))
    return null;
  return ["coming soon", "free"].includes(s)
    ? "Event information"
    : "Get tickets";
}

// A missing order belongs to an older catalog. Explicit null means unranked.
const legacyArtistOrder = new Map([
  ["manic-focus", 10],
  ["lucid-vision", 20],
  ["buttonz", 30],
  ["butl3r", 40],
  ["doses", 50],
  ["acorns", 60],
]);
function artistOrder(artist) {
  const value = Object.hasOwn(artist, "order")
    ? artist.order
    : legacyArtistOrder.get(artist.slug);
  return value ?? Infinity;
}

export function compareArtists(a, b) {
  return (
    artistOrder(a) - artistOrder(b) ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}

export function postOrder(a, b) {
  return (
    (a.date && b.date
      ? +asDate(b.date) - +asDate(a.date)
      : Number(!a.date) - Number(!b.date)) || a.slug.localeCompare(b.slug)
  );
}

export const stage = "/Resources/Placeholders/forest-dance-floor.webp";
// Hidden archive images remain eligible as homepage banners.
export function homepagePhoto(content) {
  const selected = (content.gallery || [])
    .filter((item) => item.homepageBanner && item.image && !item.video)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  return {
    ...selected,
    image: selected?.image || stage,
    alt:
      selected?.alt ||
      selected?.name ||
      "A crowd under amber lights at an outdoor electronic show",
  };
}

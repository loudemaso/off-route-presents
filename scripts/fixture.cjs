// Only loaded by the disposable test server. No CMS or Identity credentials.
const original = global.fetch;
const basic = {
  image: "/Resources/Brand/lou-demaso.webp",
  imageWidth: 800,
  imageHeight: 800,
  alt: "Sample",
  summary: "Test entry",
  body: '<p>Story <a href="https://example.org">site</a></p>',
};
const artist = {
  ...basic,
  id: "a",
  name: "Sample Artist",
  slug: "sample-artist",
  genre: "Electronic",
  home: "Denver",
  links: [["Listen", "https://example.org"]],
};
const event = {
  ...basic,
  id: "e",
  name: "Sample Show",
  slug: "sample-show",
  start: "2099-12-18T20:00:00",
  ticket: "https://example.org",
  lineup: ["a"],
  venue: "Venue",
  city: "Denver",
  state: "CO",
  doors: "2099-12-18T19:00:00",
  age: "18+",
  price: "$20",
  ticketStatus: "On sale",
};
const post = {
  ...basic,
  id: "p",
  name: "A Story &amp; Photos",
  slug: "a-story",
  date: "2026-12-04",
  category: "Feature",
  byline: "Editor",
  events: ["e"],
  artists: ["a"],
};
const photo = {
  ...basic,
  id: "g",
  name: "A &amp; B",
  credit: "Artist",
  posts: ["p"],
  events: ["e"],
  artists: ["a"],
  homepageBanner: true,
};
global.fetch = async (input, ...args) => {
  const url = new URL(input.url || input);
  if (
    url.href === "https://off-route-presents.netlify.app/api/published-content"
  )
    return Response.json({
      version: 1,
      content: {
        artists: [artist],
        events: [
          event,
          {
            ...event,
            id: "past",
            slug: "past-show",
            name: "Past Show",
            start: "2020-12-18",
            doors: "",
            lineup: [],
          },
        ],
        posts: [post],
        gallery: [photo],
      },
    });
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw Error("Unexpected network call in fixture server");
  return original(input, ...args);
};

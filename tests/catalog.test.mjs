import test from "node:test";
import assert from "node:assert/strict";
test("the banner follows Notion and ignores video records", async () => {
  const { banner, stage } = await import("../app/catalog.ts");
  const gallery = [
    { id: "a", image: "/video.jpg", video: "movie", homepageBanner: true },
    {
      id: "b",
      image: "/cover.jpg",
      alt: "Show",
      homepageBanner: true,
      hideFromGallery: true,
    },
  ];
  assert.deepEqual(banner({ gallery }), { image: "/cover.jpg", alt: "Show" });
  gallery[1].homepageBanner = false;
  assert.equal(banner({ gallery }).image, stage);
});
test("Denver dates, ticket rules, missing dates and artist ordering", async () => {
  const { past, ticket, eventOrder, roster } = await import("../app/catalog.ts");
  const show = { start: "2026-07-04" };
  assert.equal(past(show, new Date("2026-07-05T05:59:59Z")), false);
  assert.equal(past(show, new Date("2026-07-05T06:00:00Z")), true);
  assert.equal(past({ start: "" }), false);
  assert.ok(eventOrder(show, { start: "" }) < 0);
  for (const ticketStatus of ["Cancelled", "canceled", "Sold out", "POSTPONED"])
    assert.equal(
      ticket({ ticket: "https://example.org/", ticketStatus }),
      null,
    );
  assert.equal(
    ticket({ ticket: "https://example.org/", ticketStatus: "Free" }),
    "Event information",
  );
  assert.equal(
    ticket({ ticket: "https://example.org/", start: "2001-01-01" }),
    null,
  );
  assert.equal(ticket({ ticket: "https://example.org/" }), "Get tickets");
  const a = roster({
    artists: [
      { name: "C", order: null },
      { name: "B", slug: "manic-focus" },
      { name: "A", order: 1 },
    ],
  });
  assert.deepEqual(
    a.map((x) => x.name),
    ["A", "B", "C"],
  );
});
test("account callbacks stay restricted and transfer retries resume without resending saved chunks", async (t) => {
  const { allowedAccountPage, accountLandingTarget, completeAccountPassword } =
    await import("../media-upload-account.mjs");
  assert.equal(
    allowedAccountPage(
      "https://react-refactor--off-route-presents.netlify.app/sign-in/",
    ),
    false,
  );
  assert.equal(
    accountLandingTarget(
      "https://off-route-presents.netlify.app/#invite_token=fixture",
    ),
    "/reset-password/#invite_token=fixture",
  );
  assert.equal(
    await completeAccountPassword(
      { updateUser: async () => true },
      { type: "recovery", user: { id: "fixture" } },
      "sample-password",
    ),
    true,
  );
  const { uploader } = await import("../app/media-upload/transfer.mjs");
  const requests = [];
  let retry = true,
    processed = false;
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.ok(url.startsWith("/api/media-upload/"));
    if (url.endsWith("start"))
      return Response.json({ id: "one", chunkSize: 3 });
    if (url.includes("/status?"))
      return Response.json({ state: processed ? "draft" : "transferring" });
    if (url.includes("/chunk?")) {
      const index = Number(new URL(url, "https://example.invalid").searchParams.get("index"));
      requests.push(index);
      if (index === 1 && retry) {
        retry = false;
        return Response.json({ error: "Retry" }, { status: 503 });
      }
    }
    if (url.endsWith("/process")) processed = true;
    return Response.json({});
  });
  const engine = uploader(
    () => {},
    () => assert.fail("Unexpected logout"),
  );
  const entry = { file: new File(["abcdef"], "photo.jpg"), state: "queued" };
  await engine.run([entry], new AbortController());
  assert.equal(entry.state, "failed");
  await engine.run([entry], new AbortController());
  assert.equal(entry.state, "draft");
  assert.deepEqual(requests, [0, 1, 1]);
});

test("show dates, doors, tickets and archive use the venue clock", async () => {
  const { dateParts, venueZone, eventPast, eventTime, ticketLabel } =
    await import("../catalog-rules.mjs");
  const boston = {
    start: "2026-12-18T19:00:00-05:00",
    ticket: "https://example.org",
  };
  assert.equal(eventTime(boston), "7:00 PM local");
  const philly = {
    start: "2026-12-19T22:00:00-05:00",
    doors: "2026-12-19T21:30:00-05:00",
  };
  assert.equal(eventTime(philly), "10:00 PM local");
  assert.equal(eventTime(philly, philly.doors), "9:30 PM local");
  const last = new Date("2026-12-19T04:59:59Z"),
    next = new Date("2026-12-19T05:00:00Z");
  assert.equal(ticketLabel(boston, last), "Get tickets");
  assert.equal(ticketLabel(boston, next), null);
  assert.equal(eventPast({ start: "2026-12-18T20:00:00-07:00" }, next), false);
  assert.equal(
    eventPast(
      { start: "2026-07-04", timeZone: "America/New_York" },
      new Date("2026-07-05T04:00:00Z"),
    ),
    true,
  );
  assert.equal(eventTime({ start: "2026-07-04" }), "");
  const midnight = { start: "2027-01-01T00:15:00+05:30" };
  assert.equal(
    dateParts(midnight.start, venueZone(midnight)).full,
    "Friday, January 1, 2027",
  );
  assert.equal(eventTime(midnight), "12:15 AM local");
  assert.equal(
    eventTime({ start: "2026-07-04T23:00:00Z", timeZone: "America/New_York" }),
    "7:00 PM local",
  );
});

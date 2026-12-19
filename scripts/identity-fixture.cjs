// Loaded only by the disposable test server. Requests never reach Identity.
if (
  process.env.NETLIFY ||
  !process.env.LOCAL_TEST_ROOT ||
  !process.env.RELEASE_TEST
)
  throw Error("Isolated release test required");
require("./fixture.cjs");
const fallback = global.fetch;
global.fetch = async (input, options) => {
  if (
    (input.url || input) !==
    "https://off-route-presents.netlify.app/.netlify/identity/user"
  )
    return fallback(input, options);
  const testId = new Headers(options?.headers ?? input.headers)
    .get("authorization")
    ?.split(".")
    .pop();
  if (!["owner", "staff", "uploader", "member"].includes(testId))
    return Response.json({}, { status: 401 });
  return Response.json({
    id: testId,
    email:
      testId === "owner" && process.env.DEV_SITE_TEST === "1"
        ? "loudemaso@gmail.com"
        : testId + "@example.invalid",
    confirmed_at: "2026-01-01",
    user_metadata: { roles: ["admin"] },
    app_metadata: {
      roles: testId === "staff" ? ["editor"] : testId === "uploader" ? ["uploader"] : [],
    },
  });
};

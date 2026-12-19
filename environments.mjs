// Public deployment policy. Keep credentials in server runtime settings.
export const siteId = "c6219a62-546a-47c1-8bc1-d670378ec22c";
export const environments = {
  live: {
    branch: "main",
    context: "production",
    indexable: true,
    origins: [
      "https://www.offroutepresents.com",
      "https://off-route-presents.netlify.app",
    ],
    workspace: "28e05163-bad8-45d3-8098-9ee8a188c883",
    images: "off-route-public-fields-v1",
    newsletter: {
      path: "/newsletter-form.html",
      name: "off-route-updates",
      notice: "",
    },
    uploads: "off-route-gallery-upload-temp-v1",
    publish: true,
  },
  dev: {
    branch: "dev",
    context: "branch-deploy",
    indexable: false,
    origins: ["https://dev--off-route-presents.netlify.app"],
    workspace: "bdaa2eb7-a9cc-4780-a382-91329a889716",
    images: "off-route-dev-fields-v1",
    newsletter: {
      path: "/api/newsletter",
      name: "off-route-updates-dev",
      notice: "Test submission only. You won’t be subscribed.",
    },
    uploads: "off-route-dev-upload-temp-v1",
    publish: false,
  },
};
export function target(build) {
  if (build?.siteId !== siteId) return;
  return Object.values(environments).find(
    (e) => e.context === build.context && e.branch === build.branch,
  );
}

// Other branch and PR hosts can render the same dev build. They have no
// allowed write origin, website callback or upload target.
export function buildPolicy(build) {
  if (
    build.siteId === siteId &&
    ["branch-deploy", "deploy-preview"].includes(build.context)
  )
    return environments.dev;
  return target(build);
}

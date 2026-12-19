export const live = process.env.SITE_MODE === "live";
export const devSite = process.env.SITE_MODE === "dev";
export const sharedEditing = live || devSite;
export const profiles = {
  admin: { name: "Lou", photo: "lou-demaso.webp" },
  editor: { name: "Brie", photo: "brie-founder-portrait.jpg" },
};
export const workspaceKey = "off-route-react-refactor-pg-v1";
export const isUtility = (path: string) =>
  /^\/(sign-in|reset-password|media-upload)\/?$/.test(path);

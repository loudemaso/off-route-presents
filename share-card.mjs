// Keep the URL tied to the published media hash. Bump the version for a new design.
export const cardPrefix = "/share/home-v1-";
export const mediaName = /^[a-f0-9]{24}\.(?:jpg|webp|png|gif|avif)$/;
export function cardPath(image) {
  const name = image.split("/").pop();
  return cardPrefix + (mediaName.test(name) ? name : "default") + ".jpg";
}

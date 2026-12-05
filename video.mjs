export function videoEmbed(source) {
  let url;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  let id;
  if (["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)) {
    id =
      url.hostname === "youtu.be"
        ? url.pathname.slice(1)
        : url.searchParams.get("v") || url.pathname.split("/")[2];
    if (/^[\w-]{11}$/.test(id || ""))
      return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (
    ["vimeo.com", "www.vimeo.com"].includes(url.hostname) &&
    /^\/\d+$/.test(url.pathname)
  )
    return "https://player.vimeo.com/video" + url.pathname;
  return null;
}

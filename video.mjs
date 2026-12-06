// Recognizable video links must not silently turn into photos when an Upload
// is present. Other direct URLs are still validated as images by media().
export function isVideoSource(source) {
  let url;
  try { url = new URL(source); } catch { return false; }
  return /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com|tiktok\.com|dailymotion\.com|dai\.ly|twitch\.tv|streamable\.com)(?:\.|$)/i.test(url.hostname)
    || /\.(?:mp4|webm|mov|m4v|ogv|avi|mkv)$/i.test(url.pathname)
    || /(?:^|\.)(?:instagram\.com|facebook\.com)$/.test(url.hostname) && /\/(?:reels?|videos?|watch)(?:\/|$)/i.test(url.pathname);
}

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

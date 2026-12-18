// Tiny fallbacks for client-only widgets. Ordinary Fields receive one seed from the server.
export const widgetCopy = {
  "homepage.newsletter.label": "Email address",
  "homepage.newsletter.placeholder": "Preview only",
  "homepage.newsletter.submit": "Sign up",
  "homepage.newsletter.success": "Preview only. No address was submitted.",
  "gallery.viewer.play": "Play video",
  "gallery.viewer.failed": "This photo couldn’t load. Please try again.",
  "gallery.viewer.related": "Related",
  "gallery.viewer.events": "Events",
  "gallery.viewer.artists": "Artists",
  "gallery.viewer.posts": "Posts",
  "error.hero.title": "We’ll be back soon",
  "error.hero.body":
    "We can’t load the site right now. Please try again shortly.",
  "error.hero.link": '{"text":"Contact Off Route","url":"/contact/"}',
} as const;

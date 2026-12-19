"""Coverage contract for the disposable Next build. Never read a deployed site."""
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit
from xml.etree import ElementTree

# Each dynamic template needs concrete examples. The fixture sitemap is checked
# independently so a new section cannot hide behind an existing template.
DYNAMIC = {
    "/[section]": ["/events/", "/artists/", "/posts/", "/gallery/", "/merch/", "/contact/"],
    "/[section]/[slug]": [
        "/artists/sample-artist/", "/events/sample-show/", "/events/past-show/", "/posts/a-story/",
    ],
}
STATIC = {"/": "/", "/newsletter-received.html": "/newsletter-received.html",
          "/media-upload": "/media-upload/", "/_not-found": "/missing-test-route/"}
# The authenticated browser cannot remain on the login flow. The release suite
# exercises both forms separately in browser-release.py and session-tests.py.
ACCOUNT = {"/sign-in", "/reset-password"}

# These exact fields belong to conditional UI, failure states or shared copy.
# Exercise each through the actual More fields menu. No wildcard exemptions.
CONDITIONAL = {
    "homepage.newsletter.success",  # Also submitted in browser-release.py
    "artists.roster.empty", "artists.roster.contact", "events.upcoming.empty",
    "events.past.empty", "posts.list.empty", "gallery.list.empty",
    "gallery.viewer.play", "gallery.viewer.failed", "gallery.viewer.related",
    "gallery.viewer.artists", "gallery.viewer.events", "gallery.viewer.posts",
    "error.hero.title", "error.hero.body", "error.hero.link",
}


def require_same(label, expected, actual):
    missing, unexpected = sorted(expected - actual), sorted(actual - expected)
    if missing or unexpected:
        raise AssertionError(f"{label}: missing {missing}, unexpected {unexpected}")


def routes(manifest, sitemap):
    built = {v for k, v in manifest.items() if k.endswith("/page")} - {"/_global-error"}
    require_same("Next routes needing layout fixtures", built, set(STATIC) | set(DYNAMIC) | ACCOUNT)
    locations = {urlsplit(el.text).path for el in ElementTree.fromstring(sitemap).findall(".//{*}loc")}
    examples = [path for group in DYNAMIC.values() for path in group]
    require_same("Fixture sitemap vs layout routes", locations, {"/", *examples})
    return [*STATIC.values(), *examples]


def inventory():
    result = subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import {fieldKeys,extraFields} from './app/fields.ts';"
        "console.log(JSON.stringify({fieldKeys,extraFields}))",
    ])
    registry = json.loads(result)
    return (set(registry["fieldKeys"]), set(registry["extraFields"]),
            json.loads(Path(".next/app-path-routes-manifest.json").read_text()))


def check_fields(registered, inline, alternate):
    # Keep the fallback list small. A field that becomes visible must graduate
    # to the page tests and no longer count under the menu-only path.
    require_same("Inline layout coverage", registered - CONDITIONAL, inline)
    require_same("Conditional coverage", CONDITIONAL, alternate)
    require_same("Registered field coverage", registered, inline | alternate)

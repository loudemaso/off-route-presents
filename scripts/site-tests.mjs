import test from "node:test";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:" + Number(process.env.LOCAL_PORT || 3000);
test("public sitemap, detail routes and canonical metadata stay on the React site", async () => {
  const response = await fetch(origin + "/sitemap.xml");
  assert.equal(response.status, 200);
  const paths = Array.from(
    (await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => new URL(m[1]).pathname,
  );
  for (const key of [
    "/",
    "/events/",
    "/artists/",
    "/posts/",
    "/gallery/",
    "/merch/",
    "/contact/",
  ])
    assert.ok(paths.includes(key), key);
  for (const path of paths) {
    const r = await fetch(origin + path);
    assert.equal(r.status, 200, path);
    assert.equal(r.headers.get("x-robots-tag")?.includes("noindex")??false,process.env.DEV_SITE_TEST==="1");
    const html = await r.text();
    assert.ok(
      html.includes(
        'rel="canonical" href="https://www.offroutepresents.com' + path + '"',
      ),
      path,
    );
    assert.match(html, /property="og:image"/);
    assert.match(html, /id="main"/);
    assert.doesNotMatch(html, /class="lab-bar"/, path);
    assert.doesNotMatch(html, /data-field=/, path);
    assert.match(html, /Contact Off Route/, path);
    assert.doesNotMatch(
      html,
      /src="\/(menu|gallery|newsletter|account-banner)\.js"/,
    );
    assert.doesNotMatch(
      html,
      /<nav[^>]*>[^]*?href="https:\/\/www.offroutepresents.com\/(?:events|gallery|artists)\/"[^]*?<\/nav>/,
    );
  }
});
test("visitor bundles omit editing code and unrelated defaults within a gzip budget", async () => {
  const { gzipSync } = await import("node:zlib");
  for (const page of ["/", "/gallery/", "/contact/"]) {
    const html = await (await fetch(origin + page)).text();
    const urls = new Set(
      Array.from(
        html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g),
        (m) => m[1],
      ),
    );
    assert.ok(urls.size >= 3);
    let size = 0;
    for (const url of urls) {
      assert.ok(url.startsWith("/_next/static/"));
      const response = await fetch(origin + url);
      assert.equal(response.status, 200);
      const js = await response.text();
      assert.ok(
        !/Save preview|Editor permissions|ProseMirror|the founder of Off Route|collective\.jacob\.management|Choose photo/.test(
          js,
        ),
        url,
      );
      size += gzipSync(js).length;
    }
    console.log(
      page,
      size,
      "gzip bytes including framework and legacy polyfills",
    );
    assert.ok(size < 205 * 1024, page);
    if (page !== "/")
      assert.doesNotMatch(
        html,
        /the founder of Off Route|collective\.jacob\.management/,
      );
  }
  const asset = await fetch(origin + "/Resources/Brand/lou-demaso.webp");
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("cache-control"), /public, max-age=3600/);
});

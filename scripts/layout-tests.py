"""Check in-place editing against the public layout on the disposable release server."""
import base64, json, os, time
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:3144"
# Use public selectors to include neighbors, even ones we never click.
snapshot = """(editing = false) => {
    const selectors = [
      'main h1','main h2','main h3','main p','main strong','.hero h1 > span','.hero h1 > em',
      '.hero-logo','.formatted','.collective .formatted','.section-head','.rule-link','.collaborators','.collaborators img',
      '.collaborators a','.print-window img','.instant-print figcaption > span',
      '.newsletter-fields label, .newsletter-label',
      '#newsletter-email:not([hidden]), .preview-placeholder','main .button',
      '.intro a','.back','.facts dt','.contact-social','.show-grid','footer .logo','.foot p','.foot-contact strong','.foot-contact a'
    ];
    if (editing) selectors.push('.lab-field');
    const boxes = {};
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach((el,i) => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        boxes[selector+"#"+i] = [r.x, r.y + scrollY, r.width, r.height, s.fontFamily, s.fontSize,
          s.fontStyle, s.fontWeight, s.lineHeight, s.letterSpacing, s.textAlign, s.textTransform,
          el.matches('#newsletter-email') ? getComputedStyle(el, '::placeholder').color : s.color];
      });
    }
    return boxes;
}"""


def compare(before, after, state):
    assert before.keys() == after.keys(), (state, before.keys() ^ after.keys())
    for key, a in before.items():
        b = after[key]
        if not (a[4:] == b[4:] and max(abs(x-y) for x,y in zip(a[:4],b[:4])) < 1):
            raise AssertionError((state, key, a, b))


def settle(page):
    page.evaluate("""async () => {
        await Promise.all(Array.from(document.images, img => {
            img.loading = 'eager';
            return img.decode().catch(() => {});
        }));
        await document.fonts.ready;
    }""")


def run(browser, width, mobile):
    ctx = browser.new_context(viewport={"width": width, "height": 844 if mobile else 900},
                              is_mobile=mobile, has_touch=mobile)
    payload = base64.urlsafe_b64encode(json.dumps({"sub":"owner","exp":int(time.time())+3600}).encode()).decode().rstrip("=")
    ctx.add_cookies([{"name":"nf_jwt","value":"local."+payload+".owner","url":origin}])
    page = ctx.new_page()
    page.set_default_timeout(12000)

    def relay(route):
        url = route.request.url
        if not url.startswith(origin+"/"): return route.abort()
        if "/.netlify/identity/" in url:
            return route.fulfill(json={"id":"owner","email":"owner@example.invalid","user_metadata":{"full_name":"Owner"},"app_metadata":{}})
        if "/.netlify/images" in url: return route.fulfill(path="Resources/Brand/off-route-white-wordmark.png")
        route.continue_()

    def hit(button):
        button.tap() if mobile else button.click()

    page.route("**/*", relay)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    tested = set()
    for route in [
        "/events/", "/", "/artists/", "/posts/", "/gallery/", "/merch/", "/contact/",
        "/artists/sample-artist/", "/events/sample-show/", "/posts/a-story/",
        "/newsletter-received.html", "/missing-test-route/"
    ]:
        page.goto(origin + route, wait_until="domcontentloaded")
        edit = page.get_by_role("button", name="Edit", exact=True)
        edit.wait_for()
        settle(page)
        before = page.evaluate(snapshot)
        hit(edit)
        page.locator(".lab-field").first.wait_for()
        settle(page)
        compare(before, page.evaluate(snapshot), (width, route))
        fields = page.locator(".lab-field:visible").evaluate_all("els=>els.map(el=>el.dataset.field)")
        outlined = page.evaluate(snapshot, True)
        for key in fields:
            if key in tested: continue
            target = page.locator(f'[data-field="{key}"]').first
            target.evaluate("el=>window.scrollBy(0,el.getBoundingClientRect().top - innerHeight/3)")
            hit(target)
            if mobile:
                page.locator(".pointed").wait_for()
                compare(outlined, page.evaluate(snapshot, True), (width, key, "selected"))
                hit(target)
            active = page.locator(".lab-field.editing")
            active.wait_for()
            if active.get_attribute("data-kind") != "picture":
                page.locator(".editing[contenteditable], .editing [contenteditable]").first.wait_for()
            compare(outlined, page.evaluate(snapshot, True), (width, key))
            if key == "homepage.hero.title":
                page.keyboard.press("Control+End")
                page.keyboard.insert_text(" Follow the music wherever it takes you, all the way into the mountains.")
                grown = page.evaluate(snapshot)
                assert grown["main h1#0"][3] > before["main h1#0"][3]
                assert grown[".hero h1 > em#0"][1] > before[".hero h1 > em#0"][1]
                page.keyboard.press("Control+z")
                compare(before, page.evaluate(snapshot), (width, key, "undo"))
            elif key == "homepage.collective.body":
                page.keyboard.press("Control+End")
                page.keyboard.insert_text(" More copy to check the wrap." * 12)
                grown = page.evaluate(snapshot)
                assert grown[".collaborators#0"][1] > before[".collaborators#0"][1]
                assert grown[".collective .formatted#0"][2] == before[".collective .formatted#0"][2]
            elif key == "homepage.founder.caption":
                assert active.locator("svg").is_visible()
                page.keyboard.insert_text("New caption")
                assert active.text_content() == "New caption" and not active.locator("svg").count()
            elif key == "footer.brand.tagline":
                page.keyboard.press("Control+End")
                page.keyboard.press("Enter")
                page.keyboard.insert_text("Third line")
                assert active.text_content().endswith("\nThird line")
            elif key == "footer.contact.email":
                page.keyboard.press("Control+a")
                page.keyboard.insert_text("New link text")
                assert active.text_content() == "New link text"
            hit(page.get_by_role("button",name="Cancel",exact=True))
            active.wait_for(state="hidden")
            compare(before, page.evaluate(snapshot), (width, key, "cancel"))
            tested.add(key)
    assert not errors, errors
    assert {"homepage.hero.title","homepage.hero.accent","homepage.collective.body",
            "events.upcoming.title","events.past.title"} <= tested
    ctx.close()
    print("PASS layout",width,len(tested))


with sync_playwright() as tools:
    browser = tools.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-proxy-server"])
    run(browser, 1440, False)
    run(browser, 390, True)
    browser.close()

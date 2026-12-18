import os, sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"),
        headless=True,
        args=["--no-proxy-server"],
    )
    p = b.new_page(
        viewport={"width": 390, "height": 844},
        is_mobile=sys.argv[1] != "desktop",
        has_touch=sys.argv[1] != "desktop",
    )
    p.set_default_timeout(9000)
    p.on("pageerror", lambda e: print("ERROR", str(e)[:300]))
    p.on(
        "console",
        lambda m: print("CONSOLE", m.text[:140]) if m.type == "error" else None,
    )
    p.on(
        "response",
        lambda r: print("http", r.status, r.url[:90]) if r.status >= 400 else None,
    )

    def relay(route):
        if "/.netlify/images?" in route.request.url:
            route.fulfill(
                path="public/Resources/Brand/off-route-white-wordmark.png",
                content_type="image/png",
            )
        elif route.request.url.startswith("http://127.0.0.1:3144/"):
            route.continue_()
        else:
            route.abort()

    p.route("**/*", relay)
    calls = []

    def trace(req):
        if req.url.endswith("/api/preview") and req.method == "POST":
            data = req.post_data_json
            calls.append((data.get("action"), data.get("keys", [])))

    p.on("request", trace)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    origin = "http://127.0.0.1:3144"

    def go(path):
        r = p.goto(origin + path, timeout=28000, wait_until="domcontentloaded")
        assert r.status == 200, (path, r.status)
        p.locator(".menu-ready").wait_for(timeout=12000)
        p.wait_for_timeout(180)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), path
        print(path, p.title(), p.locator("h1").first.inner_text()[:40])

    def button(s):
        return p.get_by_role("button", name=s, exact=True).first

    p.set_default_timeout(16000)

    mobile = sys.argv[1] != "desktop"

    def hit(el):
        if mobile:
            el.tap()
        else:
            el.click()

    if not mobile:
        p.set_viewport_size(dict(width=1280, height=860))

    def enter():
        button("Edit").wait_for()
        hit(button("Edit"))
        p.locator(".lab-edit").wait_for(state="attached")
        p.locator("footer [data-field]").first.wait_for(state="attached")
        assert not p.locator(
            "header [data-field],.prose [data-field],.show-grid [data-field],.people-grid [data-field],.story-card [data-field],.gallery-collage [data-field]"
        ).count()
        assert p.locator("footer [data-field]").count() == 6

    def select(key):
        el = button(key)
        el.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        p.wait_for_timeout(190)
        if mobile:
            el.tap()
            assert not p.locator(".field-panel,.rich-copy,.native-copy").count(), key
            assert not p.evaluate(
                "document.activeElement.matches('input,textarea,[contenteditable=true]')"
            ), key
        else:
            el.hover()
        p.locator(".field-readout code").filter(has_text=key).wait_for()
        assert p.locator(".field-readout code").text_content() == key, key
        hit(el)
        assert p.locator(".field-readout code").text_content() == key
        if not p.locator(".lab-field.editing[data-kind=picture]").count():
            control = p.locator(".lab-field.editing :is(.native-copy,.ProseMirror)")
            control.wait_for()
            assert control.evaluate("el=>el===document.activeElement"), key
            assert not p.locator(".copy-tools,[aria-label='Text formatting']").count()
            if not p.locator(".lab-field.editing[data-kind=link]").count():
                assert not p.locator(".field-panel").count(), key
        print("open", key)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), key

    def cancel():
        hit(button("Cancel"))

    def save():
        hit(button("Save preview"))
        p.locator(".lab-status").filter(has_text="Saved to preview").wait_for()
        print("saved")

    def edit_link(k, txt, url):
        select(k)
        # The label stays on the page while the destination belongs to the toolbar.
        label = p.locator(".lab-field.editing").get_by_label("Display text", exact=True)
        assert label.evaluate("e=>e===document.activeElement")
        assert (
            not p.locator(".lab-bar").get_by_label("Display text", exact=True).count()
        )
        label.fill(txt)
        f = p.locator(".lab-bar").get_by_label("URL", exact=True)
        f.fill("javascript:void(0)")
        assert button("Save preview").is_disabled()
        f.fill(url)
        assert label.input_value() == txt
        assert button("Save preview").is_enabled()
        save()

    def photo(k, path, title):
        select(k)
        assert p.get_by_role("button", name="Choose photo", exact=True).count()
        p.locator("input[type=file]").set_input_files(path)
        p.wait_for_function(
            """()=>document.querySelector('.photo-row img')?.src.startsWith('data:image/')""",
            timeout=16000,
        )
        p.get_by_label("Alt text", exact=True).fill(title)
        p.get_by_label("Photo credit (optional)").fill("Sample credit")
        save()

    bar = p.locator(".lab-bar")

    def signed_out():
        bar.wait_for(state="detached")
        assert not p.locator(
            ".lab-edit, [data-field], header [inert], header[inert]"
        ).count()

    def sign_in():
        go("/sign-in/")
        signed_out()
        hit(button("Sign in to preview"))
        p.wait_for_url(origin + "/")
        button("Edit").wait_for()
        assert bar.count() == 1
        assert bar.locator("button,a").evaluate_all(
            "els => els.map(e => e.getAttribute('aria-label'))"
        ) == ["Edit", "Media Upload", "Account: Lou"]
        assert bar.locator("a").get_attribute("href") == "/media-upload/"
        assert bar.evaluate("el=>el.scrollWidth<=el.clientWidth+1")

    def logout():
        before = p.url
        hit(button("Account: Lou"))
        assert not bar.get_by_text("Visitor", exact=True).count()
        assert not button("Copy editor link").count()
        hit(button("Log out"))
        signed_out()
        assert p.url == before

    go("/#editor=" + "a" * 36 + "." + "b" * 36)
    signed_out()
    assert not p.locator(
        'header a[href="/sign-in/"],footer a[href="/sign-in/"]'
    ).count()
    assert all(a == "catalog" for a, _ in calls)
    sign_in()
    if sys.argv[1] != "permissions":
        hit(bar.get_by_role("link", name="Media Upload"))
        p.wait_for_url(origin + "/media-upload/")
        p.get_by_text("Media Upload is view-only", exact=False).wait_for()
        assert p.locator("#upload-fields").evaluate("el => el.disabled")
        assert p.locator(".upload-picker").is_disabled()
        assert not button("Edit").count()
        logout()
        sign_in()
    sibling = p.locator(".collaborators a").nth(4).get_attribute("href")
    if sys.argv[1] == "permissions":
        button("Edit").tap()

        def hit(key):
            target = button(key)
            target.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            p.wait_for_timeout(180)
            target.tap(force=True)
            p.locator(".field-readout code").filter(has_text=key).wait_for()

        def menu(key):
            hit(key)
            button("Permissions for " + key).tap()
            p.locator(".permission-panel").wait_for()

        def toggle(name):
            button(name).tap()
            button(
                ("Unlock " if name.startswith("Lock ") else "Lock ")
                + name.split(" ", 1)[1]
            ).wait_for()

        lou = "collective.lou.bio"
        menu(lou)
        toggle("Lock instance collective.lou")
        toggle("Lock type PersonCard")
        button("Close permissions").tap()
        button("Account: Lou").tap()
        p.get_by_label("View as").select_option("editor")
        for key in [lou, "collective.jacob.name", "collective.megan.photo"]:
            hit(key)
            hit(key)
            assert not p.locator(".field-panel,.native-copy,.rich-copy").count()
            assert p.locator(".field-tools [role=img]").count()
        assert button("homepage.founder.photo").is_enabled()
        button("Account: Brie").tap()
        p.get_by_label("View as").select_option("admin")
        menu(lou)
        toggle("Unlock type PersonCard")
        toggle("Unlock instance collective.lou")
        button("Close permissions").tap()
        menu("footer.contact.email")
        toggle("Lock instance global.footer")
        button("Close permissions").tap()
        go("/contact/")
        button("Edit").tap()
        button("Account: Lou").tap()
        p.get_by_label("View as").select_option("editor")
        assert button("footer.social.instagram").is_disabled()
        assert button("contact.hero.email").is_enabled()
        assert p.locator("header [data-field], .prose [data-field]").count() == 0
        assert not errors, errors
        print(
            "PASS instance, type, admin/editor switching, inherited locks and cross-page footer"
        )
        sys.exit(0)
    enter()
    assert p.locator(".collaborators [data-field]").count() == 20
    assert p.locator(".collaborators [data-kind=link]").count() == 8
    assert p.locator("main [data-field]").count() > 40
    select("homepage.about.body")
    paragraph = p.locator(".ProseMirror")
    old = paragraph.inner_text()
    p.keyboard.press("Control+a")
    p.keyboard.press("Control+b")
    p.keyboard.insert_text("Plain first")
    paragraph.evaluate("""el=>{
        const data=new DataTransfer()
        data.setData('text/plain',' & second')
        data.setData('text/html','<strong> &amp; second</strong>')
        el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    }""")
    assert paragraph.inner_text() == "Plain first & second", paragraph.inner_text()
    assert not paragraph.locator("strong,b,a,em,u,s").count()
    cancel()
    assert button("homepage.about.body").inner_text() == old
    if mobile:
        for key in [
            "homepage.hero.title",
            "homepage.founder.caption",
            "homepage.newsletter.placeholder",
            "homepage.newsletter.submit",
            "homepage.newsletter.label",
        ]:
            select(key)
            cancel()
        select("homepage.founder.photo")
        p.locator("input[type=file]").set_input_files(
            "public/Resources/Brand/jacob-butler.jpg"
        )
        p.wait_for_function(
            "document.querySelector('.photo-row img')?.src.startsWith('data:image/')"
        )
        cancel()
        assert "brie-founder-portrait" in p.locator(".instant-print img").get_attribute(
            "src"
        )
        photo(
            "homepage.founder.photo",
            "public/Resources/Brand/lou-demaso.webp",
            "New founder",
        )
        assert p.locator(".instant-print svg").count()
        photo(
            "collective.megan.photo",
            "public/Resources/Brand/jacob-butler.jpg",
            "New portrait",
        )
        edit_link(
            "collective.jacob.management", "Team booking", "mailto:booking@example.org"
        )
        select("footer.brand.tagline")
        p.locator(".lab-field.editing textarea.native-copy").fill(
            "Two lines\nOne footer"
        )
        save()
        hit(button("Done"))
        assert (
            p.locator(".collaborators a").nth(5).get_attribute("href")
            == "mailto:booking@example.org"
        )
        assert p.locator(".collaborators a").nth(4).get_attribute("href") == sibling
        go("/")
        p.locator('img[alt="New founder"]').wait_for(state="attached")
        for alt in ["New founder", "New portrait"]:
            img = p.locator('img[alt="' + alt + '"]')
            img.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            p.wait_for_timeout(440)
            print(
                alt,
                img.evaluate(
                    "e=>[e.src.slice(0,10),e.complete,e.naturalWidth,e.loading]"
                ),
            )
        p.wait_for_function(
            """()=>["New founder","New portrait"].every(alt=>{const img=document.querySelector('img[alt="'+alt+'"]');return img?.src.startsWith("blob:") && img.naturalWidth>0})"""
        )
        print("Verified both stored photos decoded after reload")
        assert p.locator('img[alt="New portrait"]').count()
        assert p.locator(".collective figcaption").inner_text() == "Sample credit"
        assert p.locator(".collaborators a").nth(5).inner_text() == "Team booking"
        go("/gallery/")
        p.locator("footer p").filter(has_text="One footer").wait_for()
        scopes = [
            keys
            for action, keys in calls
            if action == "read" and "gallery.hero.title" in keys
        ]
        assert any(
            "footer.brand.tagline" in keys and "homepage.founder.photo" not in keys
            for keys in scopes
        )
        print("Gallery read scope", len(scopes[0]))
        enter()
        hit(button("Done"))
        hit(p.locator(".gallery-open").first)
        p.locator("dialog[open]").wait_for()
    else:
        for key in p.locator(".collaborators [data-field]").evaluate_all(
            "els=>els.map(e=>e.dataset.field)"
        ):
            select(key)
            if key == "collective.lou.name":
                p.locator(".lab-field.editing input.native-copy").fill("A new name")
                save()
            else:
                cancel()
        photo(
            "collective.lou.photo",
            "public/Resources/Brand/brie-founder-portrait.jpg",
            "New Lou portrait",
        )
        photo(
            "collective.jacob.photo",
            "public/Resources/Brand/lou-demaso.webp",
            "New Jacob portrait",
        )
        edit_link(
            "footer.social.instagram", "Test social", "https://example.org/profile"
        )
        hit(button("Account: Lou"))
        p.get_by_label("More fields").select_option("gallery.viewer.related")
        p.locator(".field-panel input").fill("Also here")
        save()
        hit(button("Done"))
        assert (
            p.locator("header .instagram").get_attribute("href")
            == "https://www.instagram.com/offroutepresents/"
        )
        assert p.locator("footer .instagram").get_attribute("target") == "_blank"
        assert (
            p.locator(".collaborators article").nth(1).locator("h3").inner_text()
            == "A new name"
        )
        go("/contact/?source=test#main")
        enter()
        logout()
        calls.clear()
        go("/contact/")
        signed_out()
        assert all(a == "catalog" for a, _ in calls)
        assert not p.locator('footer a[href="https://example.org/profile"]').count()
        sign_in()
        p.locator('footer a[href="https://example.org/profile"]').wait_for()
        for path in [
            "/artists/sample-artist/",
            "/events/sample-show/",
            "/posts/a-story/",
            "/contact/",
            "/posts/",
            "/events/",
            "/artists/",
            "/merch/",
            "/newsletter-received.html",
        ]:
            go(path)
            p.locator('footer a[href="https://example.org/profile"]').wait_for()
            enter()
            assert p.locator(
                "header a,.prose a,.show-grid a,.people-grid a,.story-card a,.ticket-action a.button,.gallery-collage button"
            ).evaluate_all("els=>els.every(el=>!!el.closest('[inert]'))")
            hit(button("Done"))
        go("/gallery/")
        hit(p.locator(".gallery-open").first)
        p.locator(".gallery-related h2").filter(has_text="Also here").wait_for()
    print("PASS", sys.argv[1], errors)
    assert not errors, errors

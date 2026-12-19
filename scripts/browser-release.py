"""Run against disposable Postgres, Blobs and a mock Identity service only."""
import base64, json, os, time
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:3144"
dev_site = os.getenv("DEV_SITE_TEST") == "1"
with sync_playwright() as tools:
    browser = tools.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-proxy-server"])
    # Use the public URL in the browser but serve every request from the
    # disposable release server. No account data or traffic reaches production.
    site = ("https://dev--off-route-presents.netlify.app" if dev_site
            else "https://www.offroutepresents.com")
    for mobile in (False, True):
        ctx = browser.new_context(viewport={"width": 390 if mobile else 1300, "height": 860},
                                  is_mobile=mobile, has_touch=mobile, service_workers="block")
        def serve_local(route):
            req = route.request
            if req.method != "GET" or not req.url.startswith(site + "/"):
                return route.abort()
            response = ctx.request.get(origin + req.url[len(site):], max_redirects=0)
            route.fulfill(response=response)
        ctx.route("**/*", serve_local)
        page = ctx.new_page()
        page.set_default_timeout(10000)
        for suffix in ("", "/"):
            page.goto(site + "/sign-in" + suffix, wait_until="domcontentloaded")
            for field, sample in [("email", "typing@example.invalid"), ("password", "input-check")]:
                control = page.locator(f"#upload-signin input[name={field}]")
                control.tap() if mobile else control.click()
                control.press_sequentially(sample)
                assert control.input_value() == sample
            assert page.locator("#upload-signin button").is_enabled()
            page.locator("#forgot-password").click()
            page.locator("#upload-recovery input").fill("typing@example.invalid")
            assert page.locator("#upload-recovery button").is_enabled()
            page.goto(site + "/reset-password" + suffix, wait_until="domcontentloaded")
            page.get_by_text("Open your recovery link to choose a new password.", exact=True).wait_for()
        ctx.close()
        print("PASS sign-in typing and recovery with and without slash", "touch" if mobile else "desktop")

    for user in ["owner", "staff"]:
        mobile = user=="staff"
        display_name = "Long Display Name for " + user
        ctx=browser.new_context(viewport={"width":390 if mobile else 1300,"height":860},is_mobile=mobile,has_touch=mobile)
        payload=base64.urlsafe_b64encode(json.dumps({"sub":user,"exp":int(time.time())+3600}).encode()).decode().rstrip("=")
        ctx.add_cookies([{"name":"nf_jwt","value":"local."+payload+"."+user,"url":origin}])
        # The same disposable workspace is read by the staff account below.
        if user == "owner":
            for field, scope in [("collective.jacob.photo", None),
                                 ("collective.lou.photo", "instance"),
                                 ("homepage.about.title", "type"),
                                 ("homepage.newsletter.success", None)]:
                data = {"action":"lock", "key":field, "locked":True}
                if scope:
                    data["scope"] = scope
                lock = ctx.request.post(origin+"/api/fields", headers={"Origin": origin},
                                        data=data)
                assert lock.ok, (field, lock.status)
        page=ctx.new_page()
        page.set_default_timeout(12000)
        def relay(route):
            url=route.request.url
            if not url.startswith(origin+"/"): return route.abort()
            if "/.netlify/identity/" in url:
                return route.fulfill(json={"id":user,"email":user+"@example.invalid","user_metadata":{"full_name":display_name},"app_metadata":{}})
            if "/.netlify/images" in url: return route.abort()
            route.continue_()
        page.route("**/*",relay)
        page.on("pageerror",lambda error: print("ERROR",error))
        page.on("response",lambda r: print(r.status,r.url) if r.status>=400 else None)
        page.goto(origin+"/",wait_until="domcontentloaded")
        def hit(name):
            b=page.get_by_role("button",name=name,exact=True).first
            b.tap() if mobile else b.click()
        def aligned(selector):
            panel = page.locator(selector)
            panel.wait_for()
            assert panel.evaluate("""el => {
                const bar = el.closest('.lab-bar').querySelector('.lab-inner').getBoundingClientRect();
                const box = el.getBoundingClientRect();
                return Math.abs(bar.left - box.left) < 1 && Math.abs(bar.right - box.right) < 1
                    && bar.left >= 0 && bar.right <= innerWidth && el.scrollWidth <= el.clientWidth;
            }"""), selector
        edit = page.get_by_role("button", name="Edit", exact=True)
        media = page.get_by_role("link", name="Media Upload", exact=True)
        badge = page.get_by_role("button", name="Account: "+display_name)
        edit.wait_for()
        page.evaluate("document.fonts.ready")
        assert badge.inner_text().strip() == "L"
        assert not badge.locator("svg").count()
        assert not media.inner_text().strip() and media.locator("svg").is_visible()
        assert edit.evaluate("""button => {
            const range = document.createRange();
            range.selectNodeContents(button.lastChild);
            return range.getClientRects().length === 1;
        }""")
        for control in (edit, media, badge):
            box = control.bounding_box()
            assert min(box["width"], box["height"]) >= 44
            assert 0 <= box["x"] <= page.viewport_size["width"] - box["width"]
        hit("Account: "+display_name)
        page.get_by_text(display_name, exact=True).wait_for()
        aligned(".account-panel")
        page.keyboard.press("Escape")
        assert badge.evaluate("button => button === document.activeElement")
        print("PASS account badge, picture link and single-line Edit", page.viewport_size["width"])
        page.route("**/api/media-upload/chunks/config",lambda r:r.fulfill(json={"chunkSize":2000000,"limit":50000000}))
        page.route("**/api/media-upload/chunks/start",lambda r:r.fulfill(json={"id":"test","chunkSize":2000000,"count":1}))
        page.route("**/api/media-upload/chunks/chunk?*",lambda r:r.fulfill(json={"received":0}))
        page.route("**/api/media-upload/process",lambda r:r.fulfill(status=202,body=""))
        states=iter([{"state":"transferring"},{"state":"draft","message":"Draft recorded"}])
        page.route("**/api/media-upload/chunks/status?*",lambda r:r.fulfill(json=next(states)))
        media.tap() if mobile else media.click()
        page.wait_for_url(origin + "/media-upload/")
        page.get_by_role("button", name="Account: "+display_name).wait_for()
        assert media.is_visible() and not page.locator(".photo-hint").count()
        hit("Edit")
        photo = "footer.brand.logo"
        page.locator(".photo-hint").first.wait_for()
        hit(photo)
        if mobile:
            hit(photo)
        aligned(".field-panel")
        hit("Cancel")
        hit("Done")
        edit.wait_for()
        assert not page.locator(".photo-hint").count()
        print("PASS working Edit and photo panel on Media Upload", user)
        page.locator("#upload-choose:enabled").wait_for()
        page.locator("#upload-photos").set_input_files("Resources/Brand/brie-founder-portrait.jpg")
        page.locator("#upload-start:enabled").click()
        page.get_by_text("Draft recorded",exact=True).wait_for()
        page.goto(origin + "/", wait_until="domcontentloaded")
        page.get_by_role("button", name="Edit", exact=True).wait_for()
        if not dev_site:
            page.route("**/newsletter-form.html", lambda route: route.fulfill(status=200, body="Thanks"))
        page.locator("#newsletter-email").fill("test@example.invalid")
        hit("Sign up")
        page.get_by_text("You’re on the list!", exact=True).first.wait_for()
        hit("Edit")
        hit("Account: "+display_name)
        aligned(".account-panel")
        assert not page.get_by_label("View as").count()
        assert not page.get_by_text("Reset preview").count()
        assert bool(page.locator('option[value="homepage.newsletter.success"]').count()) == (user == "owner")
        page.keyboard.press("Escape")
        for field in ["collective.jacob.photo", "collective.lou.photo", "collective.lou.name",
                      "homepage.about.title", "homepage.collective.body", "homepage.newsletter.success"]:
            assert bool(page.locator(f'[data-field="{field}"]').count()) == (user == "owner"), field
        if user == "staff":
            assert page.get_by_text("About Off Route", exact=True).is_visible()
            locked = page.locator('[data-component="collective.lou"]')
            assert locked.locator("img").is_visible() and not locked.locator(".target").count()
            locked.locator("img").scroll_into_view_if_needed()
            assert locked.evaluate("""card => {
                const b = card.querySelector("img").getBoundingClientRect();
                return card.inert && !card.contains(document.elementFromPoint(
                    b.left + b.width/2, b.top + b.height/2));
            }""")
            assert not page.locator(".lab-field.pointed").count()
        else:
            hit("collective.jacob.photo")
            hit("Permissions for collective.jacob.photo")
            aligned(".permission-panel")
            assert page.get_by_role("button", name="Unlock field photo", exact=True).is_enabled()
            hit("Close permissions")
            hit("Cancel")
        assert page.locator(".photo-hint").count() == page.locator(".lab-field[data-panel]").count()
        assert page.locator('[data-field="collective.megan.photo"] .photo-hint').evaluate("""hint => {
            const a=hint.getBoundingClientRect(), b=hint.parentNode.querySelector('img').getBoundingClientRect();
            return Math.abs(a.left+a.width/2-b.left-b.width/2) < 1 &&
                Math.abs(a.top+a.height/2-b.top-b.height/2) < 1 && getComputedStyle(hint).pointerEvents === 'none';
        }""")
        print("PASS lock visibility, permissions and photo hints", user)
        key="collective.megan.name"
        target = page.get_by_role("button", name=key, exact=True)
        readout = page.locator(".field-readout")
        pointed = page.locator(".lab-field.pointed")
        if mobile:
            hit(key)
            assert not page.locator("[contenteditable=true]").count()
            assert pointed.get_attribute("data-field") == key and key in readout.inner_text()
        else:
            target.hover()
            assert pointed.get_attribute("data-field") == key and key in readout.inner_text()
            other = "collective.lou.name"
            page.get_by_role("button", name=other, exact=True).hover()
            assert pointed.get_attribute("data-field") == other and other in readout.inner_text()
            page.get_by_role("button", name="Done", exact=True).hover()
            readout.get_by_text("Select a field", exact=True).wait_for(timeout=2500)
            assert not pointed.count()
            target.hover()
            page.mouse.move(2, 420)
            readout.get_by_text("Select a field", exact=True).wait_for(timeout=2500)
            assert not pointed.count()
            print("PASS mouse leave clears the highlight and toolbar without a click")
            target.focus()
            page.keyboard.press("Tab")
            page.keyboard.press("Shift+Tab")
            assert pointed.get_attribute("data-field") == key and key in readout.inner_text()
            page.keyboard.press("Enter")
            page.locator(".lab-field.editing[contenteditable]").wait_for()
            hit("Cancel")
        hit(key)
        control = page.locator(".lab-field.editing[contenteditable]")
        control.wait_for()
        original = control.text_content()
        click = page.touchscreen.tap if mobile else page.mouse.click
        control.tap() if mobile else control.click()
        assert control.is_visible()
        click(2, 420)
        edit.wait_for(timeout=3000)
        assert not page.locator(".lab-edit, .lab-field").count()
        assert page.url == origin+"/" and badge.is_visible()

        def reopen():
            hit("Edit")
            if mobile:
                hit(key)
            hit(key)
            control.wait_for()
            assert control.text_content() == original
        reopen()
        control.fill("Unsaved changes")
        dialogs = []
        def discard(dialog):
            dialogs.append(dialog.message)
            dialog.dismiss() if len(dialogs) == 1 else dialog.accept()
        page.on("dialog", discard)
        click(2, 420)
        assert len(dialogs) == 1 and control.text_content() == "Unsaved changes"
        # Click a different field. The same gesture must not open it or follow a link.
        neighbor = page.get_by_role("button", name="collective.megan.email", exact=True)
        neighbor.scroll_into_view_if_needed()
        box = neighbor.bounding_box()
        click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
        edit.wait_for(timeout=3000)
        page.remove_listener("dialog", discard)
        assert len(dialogs) == 2 and page.url == origin+"/"
        reopen()
        print("PASS outside exit, keep and discard draft, re-enter", "touch" if mobile else "desktop")
        control.fill("Edited by "+user)
        if not mobile:
            page.mouse.move(2, 420)
            hit("Permissions for "+key)
            hit("Close permissions")
            assert page.locator(".lab-field.editing[contenteditable]").text_content() == "Edited by "+user
        hit("Save changes")
        page.locator(".lab-status").filter(has_text="Saved").wait_for()
        aligned(".lab-status")
        assert "Edited by "+user in ctx.request.get(origin+"/").text()
        hit("Account: "+display_name)
        hit("Log out")
        page.locator(".lab-bar").wait_for(state="detached")
        assert page.url==origin+"/"
        assert not page.locator("[data-field],.lab-edit").count()
        print("PASS browser",user,"save and logout")
        ctx.close()
    browser.close()

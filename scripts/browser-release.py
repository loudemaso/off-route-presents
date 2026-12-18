"""Run against disposable Postgres, Blobs and a mock Identity service only."""
import base64, json, os, time
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:3144"
with sync_playwright() as tools:
    browser = tools.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-proxy-server"])
    for user in ["owner", "staff"]:
        mobile = user=="staff"
        ctx=browser.new_context(viewport={"width":390 if mobile else 1300,"height":860},is_mobile=mobile,has_touch=mobile)
        payload=base64.urlsafe_b64encode(json.dumps({"sub":user,"exp":int(time.time())+3600}).encode()).decode().rstrip("=")
        ctx.add_cookies([{"name":"nf_jwt","value":"local."+payload+"."+user,"url":origin}])
        page=ctx.new_page()
        page.set_default_timeout(12000)
        def relay(route):
            url=route.request.url
            if not url.startswith(origin+"/"): return route.abort()
            if "/.netlify/identity/" in url:
                return route.fulfill(json={"id":user,"email":user+"@example.invalid","user_metadata":{"full_name":user},"app_metadata":{}})
            if "/.netlify/images" in url: return route.abort()
            route.continue_()
        page.route("**/*",relay)
        page.on("pageerror",lambda error: print("ERROR",error))
        page.on("response",lambda r: print(r.status,r.url) if r.status>=400 else None)
        page.goto(origin+"/",wait_until="domcontentloaded")
        def hit(name):
            b=page.get_by_role("button",name=name,exact=True).first
            b.tap() if mobile else b.click()
        page.get_by_role("button", name="Edit", exact=True).wait_for()
        page.route("**/newsletter-form.html", lambda route: route.fulfill(status=200, body="Thanks"))
        page.locator("#newsletter-email").fill("test@example.invalid")
        hit("Sign up")
        page.get_by_text("You’re on the list!", exact=True).first.wait_for()
        hit("Edit")
        hit("Account: "+user)
        assert not page.get_by_label("View as").count()
        assert not page.get_by_text("Reset preview").count()
        page.keyboard.press("Escape")
        key="collective.megan.name"
        if mobile:
            hit(key)
            assert not page.locator(".native-copy").count()
        hit(key)
        page.locator(".lab-field.editing .native-copy").fill("Edited by "+user)
        hit("Save changes")
        page.locator(".lab-status").filter(has_text="Saved").wait_for()
        assert "Edited by "+user in ctx.request.get(origin+"/").text()
        hit("Account: "+user)
        hit("Log out")
        page.locator(".lab-bar").wait_for(state="detached")
        assert page.url==origin+"/"
        assert not page.locator("[data-field],.lab-edit").count()
        print("PASS browser",user,"save and logout")
        ctx.close()
    browser.close()

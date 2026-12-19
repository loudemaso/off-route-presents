# Run as part of the isolated release harness only.
import time, base64, json, os, sys
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
origin="http://127.0.0.1:3144"
site="https://dev--off-route-presents.netlify.app" if os.getenv("DEV_SITE_TEST")=="1" else "https://www.offroutepresents.com"
assert os.environ.get("RELEASE_TEST")=="1"
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--no-proxy-server"])
 for role in ("owner","staff","uploader","member"):
  touch=role=="staff"
  ctx=browser.new_context(viewport={"width":390 if touch else 1280,"height":843},is_mobile=touch,has_touch=touch,service_workers="block")
  page=ctx.new_page()
  page.set_default_timeout(9000)
  payload=base64.urlsafe_b64encode(json.dumps({"sub":role,"exp":int(time.time())+3600}).encode()).decode().rstrip("=")
  def mock(route):
   req=route.request
   if not req.url.startswith(site+'/'):return route.abort()
   path=req.url[len(site):]
   if path.startswith("/.netlify/identity/"):
    if path.startswith("/.netlify/identity/token"):
     return route.fulfill(json={"access_token":"local."+payload+"."+role,"expires_in":3600,"token_type":"bearer","refresh_token":"dummy"})
    if path.startswith("/.netlify/identity/user"):
     return route.fulfill(json={"id":role,"email":role+"@example.invalid","user_metadata":{"full_name":role},"app_metadata":{},"confirmed_at":"2026-12-18T00:00:00Z"})
    return route.fulfill(json={})
   if path.startswith('/.netlify/images'):return route.abort()
   if path.startswith('/api/media-upload/chunks/config'):return route.fulfill(json={"ready":True})
   if req.method!='GET' and not (path=='/api/fields' and req.post_data_json.get('action')=='read'):return route.abort()
   headers={"origin":origin}
   cookie=req.header_value('cookie')
   if cookie:headers["cookie"]=cookie
   if req.method=='POST':headers["content-type"]="application/json"
   response=ctx.request.fetch(origin+path,method=req.method,headers=headers,data=req.post_data,max_redirects=0)
   route.fulfill(response=response)
  ctx.route("**/*",mock)
  page.on("pageerror",lambda exc:print("Page exception",type(exc).__name__))
  page.goto(site+'/sign-in',wait_until='domcontentloaded')
  page.locator('#upload-signin input[type=email]').fill(role+"@example.invalid")
  page.locator('#upload-signin input[type=password]').fill("local-form-fixture")
  page.locator('#upload-signin button').click()
  if role=="member":
   page.get_by_text('This account does not have website management access.').wait_for()
   assert not page.locator('.lab-bar').count()
   print('PASS member refused management',flush=True)
  elif role=="uploader":
   page.wait_for_url(site+'/')
   page.get_by_role('link',name='Media Upload',exact=True).click()
   page.wait_for_url(site+'/media-upload/')
   page.get_by_role('button',name='Account: '+role).wait_for()
   assert not page.get_by_role('button',name='Edit',exact=True).count()
   print('PASS upload-only account retains upload access without editing',flush=True)
  else:
   page.wait_for_url(site+'/')
   page.get_by_role('button',name='Edit',exact=True).wait_for()
   page.get_by_role('link',name='Media Upload',exact=True).wait_for()
   page.goto(site+'/contact/?source=test#main',wait_until='domcontentloaded')
   page.get_by_role('button',name='Account: '+role).click()
   page.get_by_role('button',name='Log out',exact=True).click()
   page.locator('.lab-bar').wait_for(state='detached')
   assert page.url==site+'/contact/?source=test#main'
   page.reload(wait_until='networkidle')
   assert not page.locator('.lab-bar').count()
   print('PASS',role,'sign-in via SDK, redirect, toolbar, page reload, logout on deep URL',flush=True)
  ctx.close()
 browser.close()

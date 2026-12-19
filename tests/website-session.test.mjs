import test from "node:test";
import assert from "node:assert/strict";
import { websiteUser, IDENTITY_AUTHORITY } from "../website-session.mjs";
import { createChunkAPI } from "../media-upload-chunks.mjs";
import { requireUploader } from "../media-upload-service.mjs";
import { testRuntime, testBuild, testEnv } from "./media-upload-fixture.mjs";
const token = (claims = {}, signature = "synthetic") => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ sub: "website-user", exp: Math.floor(Date.now()/1000)+3600, ...claims })).toString("base64url") + "." + signature;
const request = (cookie, path = "/media-upload/", method = "GET") => new Request("https://preview.example" + path, { method, headers: { ...(cookie ? { cookie } : {}), origin: "https://preview.example" } });
test("website verifier uses only fixed project authority, rejects ambiguity, expiration and unverified claims", async () => {
  let calls = 0;
  const accepted = token();
  const verify = async (url, options) => {
    calls++;
    assert.equal(url, IDENTITY_AUTHORITY);
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.cookie, undefined);
    return options.headers.Authorization === "Bearer " + accepted ? Response.json({ id: "website-user" }) : Response.json({}, { status: 401 });
  };
  for (const cookie of [null, "nf_jwt=garbage", "nf_jwt="+token({exp:0}), "nf_jwt="+accepted+"; nf_jwt="+accepted, "nf_jwt=%broken"])
    assert.equal(await websiteUser(testRuntime, request(cookie), verify), null);
  assert.equal(calls, 0);
  const user = await websiteUser(testRuntime, request("nf_jwt="+accepted), verify);
  assert.equal(user.id, "website-user");
  for (const forged of [token({}, "tampered"), token({iss:"https://other.example"}), token({aud:"another-site"})])
    assert.equal(await websiteUser(testRuntime, request("nf_jwt="+forged), verify), null);
  assert.equal(await websiteUser(testRuntime, request("nf_jwt="+accepted), async()=>Response.json({id:"different-user"})), null);
  assert.equal(await websiteUser(testRuntime, request("nf_jwt="+accepted), async()=>{throw Error("offline");}), null);
});
test("every chunk endpoint and background admission reject missing website login before storage access", async () => {
  const handler = createChunkAPI({env:testEnv,build:testBuild,storeFactory:()=>{throw Error("Must not open storage");}});
  for (const [action,method] of [["config","GET"],["start","POST"],["chunk","PUT"],["status","GET"],["receipt","GET"],["cancel","POST"],["process","POST"]]) {
    const req = request(null,"/api/media-upload/chunks/"+action,method);
    assert.equal((await handler(req,testRuntime,{process:action==="process"})).status,401,action);
  }
});
test("Only website roles authorize uploads on either branch",async()=>{
 for (const context of ["production","branch-deploy"]) {
 const runtime={deploy:{context}};
 const actor=async()=>({id:"website-user",roles:["editor"]});
 const one=await requireUploader(actor,runtime,request(null));
 assert.deepEqual(one,await requireUploader(actor,{...runtime,user:{id:"other-team"}},request(null)));
 await assert.rejects(requireUploader(async()=>({id:"website-user"}),runtime,request(null)),/access/);
 }
});
test("each server request rechecks Identity, so revoked session cannot reuse previous authentication", async () => {
  let valid = true, calls = 0;
  const identity = (context,req)=>websiteUser(context,req,async()=>{calls++;return valid?Response.json({id:"website-user",app_metadata:{roles:["editor"]}}):Response.json({}, {status:401});});
  const req=request("nf_jwt="+token());
  await requireUploader(identity,testRuntime,req);
  valid=false;
  await assert.rejects(requireUploader(identity,testRuntime,req));
  assert.equal(calls,2);
});
test("production upload permissions do not follow self-registration or profile data", async () => {
  const production={deploy:{context:"production"}};
  const check=account=>requireUploader(async()=>({id:"test",...account}),production,request(null));
  await assert.rejects(check({email:"person@example.invalid",confirmed:true,user_metadata:{roles:["admin"]}}),/access/);
  await assert.rejects(check({email:"brie@offroutepresents.com",confirmed:false}),/access/);
  for(const role of ["admin","editor","uploader"]) await check({roles:[role]});
  await check({email:"brie@offroutepresents.com",confirmed:true});
});

test("live account pages accept either trailing slash spelling on the approved origin", async () => {
  const { allowedAccountPage } = await import("../media-upload-account.mjs");
  const site = "https://www.offroutepresents.com";
  for (const path of ["/sign-in", "/reset-password"]) {
    for (const suffix of ["", "/", "?from=mail#forgot-password", "/#forgot-password"])
      for (const base of [site, "https://dev--off-route-presents.netlify.app"])
        assert.equal(allowedAccountPage(base + path + suffix), true, base + path + suffix);
    for (const origin of ["https://unrelated.example", "http://www.offroutepresents.com",
      "https://other--off-route-presents.netlify.app", "https://name@www.offroutepresents.com"])
      assert.equal(allowedAccountPage(origin + path), false, origin);
    for (const extra of ["//", "/other", "-extra"])
      assert.equal(allowedAccountPage(site + path + extra), false, path + extra);
  }
});

test("only the permanent dev deployment maps the confirmed owner without a runtime setting", async () => {
  const { websitePermissions } = await import("../website-session.mjs");
  const dev = { ...testBuild, branch: "dev", context: "branch-deploy" };
  const email = "loudemaso@gmail.com";
  const viaIdentity = async (properties) =>
    websiteUser(testRuntime, request("nf_jwt=" + token()), async () =>
      Response.json({ id: "website-user", ...properties }));
  const confirmed = await viaIdentity({ email: email.toUpperCase(), confirmed_at: "2026-01-01" });
  const denied = { role: null, upload: false };
  const full = { role: "admin", upload: true };
  assert.deepEqual(websitePermissions(confirmed, {}, dev), full);
  assert.deepEqual(websitePermissions(confirmed, { OFF_ROUTE_DISABLE_EDITS: "1" }, dev), {role:null, upload:true});
  for (const build of [testBuild, {...dev,branch:"other"}, {...dev,context:"deploy-preview"}, {...dev,siteId:"other"}])
    assert.deepEqual(websitePermissions(confirmed, {}, build), denied);
  assert.deepEqual(websitePermissions(confirmed, {OFF_ROUTE_FIELD_ADMIN_EMAIL:email}, testBuild), full);
  for (const record of [
    {email},
    {email:"other@example.invalid",confirmed_at:"2026-01-01",user_metadata:{email,roles:["admin"]}},
    {email:email+".invalid",confirmed_at:"2026-01-01"}
  ]) assert.deepEqual(websitePermissions(await viaIdentity(record), {}, dev), denied);
});

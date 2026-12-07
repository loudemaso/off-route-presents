import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { accountTools, intakeConfig, requireUploader } from "../media-upload-service.mjs";
import { accountLandingTarget, allowedAccountPage, ACCOUNT_CALLBACK } from "../media-upload-account.mjs";
import { createAccountPage } from "../netlify/functions/account.mjs";
import { createUploadPage } from "../netlify/functions/media-upload.mjs";
import { createChunkAPI } from "../media-upload-chunks.mjs";
import { fingerprint } from "../media-import.mjs";
import { ACTIVE_MEDIA_SOURCES } from "../media-intake-policy.mjs";
import { MemoryStore } from "./helpers.mjs";
import { intakeFixture, testBuild, testRuntime } from "./media-upload-fixture.mjs";
const build={...testBuild,context:"production",branch:"main"};
const runtime={deploy:{context:"production",id:build.deployId},site:{id:build.siteId}};
const origin="https://off-route-presents.netlify.app";
const req=(path,body,method="GET")=>new Request(origin+path,{method,headers:{origin,"content-type":Buffer.isBuffer(body)?"application/octet-stream":"application/json"},...(body===undefined?{}:{body:Buffer.isBuffer(body)?body:JSON.stringify(body)})});
const identity=async()=>({id:"production-website-user"});

test("production tools require exact trusted build/runtime scope while preserving protected preview",async()=>{
 assert.equal(accountTools(runtime,build),true);
 assert.equal(accountTools(testRuntime,testBuild),true);
 for(const bad of [{...build,branch:"other"},{...build,siteId:"wrong"},{...build,context:"deploy-preview"},{...build,context:null}]) assert.equal(accountTools(runtime,bad),false);
 for(const bad of [{},{...runtime,deploy:{context:"branch-deploy"}},{...runtime,deploy:{context:"production",id:"wrong"}},{...runtime,site:{id:"wrong"}}]) assert.equal(accountTools(bad,build),false);
 assert.equal(intakeConfig({NOTION_TOKEN:"fake-production-test"},build).mode,"active-media-drafts");
 assert.equal(intakeConfig({NOTION_TOKEN:"fake-production-test"},{...build,branch:"other"}),null);
 for(const path of ["/sign-in/","/reset-password/"]) {
  const result=await createAccountPage({build})(req(path),runtime);
  assert.equal(result.status,200);assert.match(await result.text(),/data-account-page/);
 }
 const loggedOut=await createUploadPage({build,env:{},identity:async()=>null})(req("/media-upload/"),runtime);
 assert.equal(loggedOut.status,200);assert.match(await loggedOut.text(),/data-upload-mode="signin"/);
 const ready=await createUploadPage({build,env:{NOTION_TOKEN:"fake-production-test"},identity})(req("/media-upload/"),runtime);
 const html=await ready.text();assert.match(html,/data-upload-mode="ready"/);assert.doesNotMatch(html,/fake-production-test/);
 const production=await requireUploader(identity,runtime);
 assert.equal(production.id,JSON.stringify(["website-v2","production-website-user"]));
 assert.equal((await requireUploader(identity,{...runtime,user:{id:"irrelevant-team"}})).id,production.id);
 assert.notEqual((await requireUploader(identity,testRuntime)).id,production.id);
 await assert.rejects(requireUploader(async()=>null,runtime));
 await assert.rejects(requireUploader(identity,{...testRuntime,user:undefined}));
});

test("every production upload route requires website authentication before storage",async()=>{
 const handler=createChunkAPI({build,env:{NOTION_TOKEN:"fake-only"},identity:async()=>null,storeFactory:()=>{throw Error("Storage must not open");}});
 for(const [action,method] of [["config","GET"],["start","POST"],["chunk","PUT"],["status","GET"],["receipt","GET"],["cancel","POST"],["process","POST"]]) {
  assert.equal((await handler(req("/api/media-upload/chunks/"+action,undefined,method),runtime,{process:action==="process"})).status,401,action);
 }
 assert.equal((await handler(req("/api/media-upload/status"),runtime)).status,401);
});

test("production website-only session uploads original bytes as Draft, retries once, and cannot adopt preview jobs",async()=>{
 const f=intakeFixture(ACTIVE_MEDIA_SOURCES),temp=new MemoryStore();
 temp.list=async function*(){yield {blobs:[...temp.values.keys()].map(key=>({key}))};};
 let signedIn=true;
 const options={build,env:{NOTION_TOKEN:"fake-production-test"},identity:async()=>signedIn?identity():null,storeFactory:()=>temp,receiptFactory:()=>f.store,clientFactory:f.clientFactory};
 const handler=createChunkAPI(options);
 const call=(action,body,method="POST",ctx=runtime,api=handler)=>api(req("/api/media-upload/chunks/"+action,body,method),ctx,{process:action==="process"});
 const bytes=await readFile("Resources/Placeholders/forest-dance-floor.webp");
 const begin=async(api=handler,ctx=runtime)=>{
  const r=await call("start",{filename:"photo.webp",size:bytes.length,hash:fingerprint(bytes)},"POST",ctx,api);assert.equal(r.status,200);return r.json();
 };
 const session=await begin();
 for(let offset=0,index=0;offset<bytes.length;offset+=session.chunkSize,index++) assert.equal((await call("chunk?id="+session.id+"&index="+index,bytes.subarray(offset,offset+session.chunkSize),"PUT")).status,200);
 assert.equal((await call("process",{id:session.id})).status,200);
 assert.equal((await call("process",{id:session.id})).status,200);
 assert.equal(f.rows.length,1);assert.equal(f.rows[0].properties.Status.status.name,"Draft");assert.deepEqual(Buffer.concat(f.files),bytes);
 const preview=createChunkAPI({...options,build:testBuild});
 const old=await begin(preview,testRuntime);
 assert.equal((await call("status?id="+old.id,undefined,"GET")).status,404);
 const other=createChunkAPI({...options,identity:async()=>({id:"different-user"})});
 assert.equal((await call("status?id="+session.id,undefined,"GET",runtime,other)).status,404);
 signedIn=false;assert.equal((await call("status?id="+session.id,undefined,"GET")).status,401);
 assert.equal(f.rows.length,1);
});

test("default production email fragments route only to fixed account pages without token persistence",()=>{
 for(const token of ["recovery_token","invite_token"]) assert.equal(accountLandingTarget(origin+"/#"+token+"=synthetic"),"/reset-password/#"+token+"=synthetic");
 for(const token of ["confirmation_token","email_change_token","access_token"]) assert.equal(accountLandingTarget(origin+"/#"+token+"=synthetic"),"/sign-in/#"+token+"=synthetic");
 for(const href of [origin+"/#ordinary",origin+"/?recovery_token=synthetic",origin+"/reset-password/#recovery_token=synthetic","https://evil.example/#recovery_token=synthetic","https://feature-gallery--off-route-presents.netlify.app/#recovery_token=synthetic"]) assert.equal(accountLandingTarget(href),null);
 assert.equal(allowedAccountPage(ACCOUNT_CALLBACK),true);
 assert.equal(allowedAccountPage("https://feature-gallery--off-route-presents.netlify.app/reset-password/"),true);
 assert.equal(allowedAccountPage("https://evil.example/reset-password/"),false);
});

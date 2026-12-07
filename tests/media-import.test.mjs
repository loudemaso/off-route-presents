import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { importPhoto, inspectPhoto, TRANSFER_LIMIT } from "../media-import.mjs";
import { intakeFixture, testSources, relationID } from "./media-upload-fixture.mjs";
const photo = await sharp({create:{width:12,height:18,channels:3,background:"#95401a"}}).jpeg().toBuffer();
const run = (f, metadata = {}) => importPhoto({bytes:photo,filename:"night.jpg",metadata,source:testSources.media,client:f.clientFactory("fake-token"),receipts:f.store});
test("shared CLI importer preserves relations, credit, immutable attachment and content dedupe", async()=>{
 const f=intakeFixture(), metadata={events:[relationID],artists:[relationID],posts:[relationID],credit:"Photo <crew>"};
 assert.equal((await run(f,metadata)).state,"draft");
 assert.deepEqual(f.files,[photo]);
 const properties=f.rows[0].properties;
 assert.equal(properties.Status.status.name,"Draft");
 assert.equal(properties.Credit.rich_text[0].text.content,metadata.credit);
 assert.equal(properties.Events.relation[0].id,relationID.replaceAll("-",""));
 assert.equal((await run(f,metadata)).state,"duplicate");
 await assert.rejects(run(f,{credit:"different"}),e=>e.status===409);
 assert.equal(f.rows.length,1);
});
test("shared importer retries failed attachments but prevents concurrent duplicate Drafts",async()=>{
 const f=intakeFixture();f.failSend();
 await assert.rejects(run(f),e=>e.status===429&&e.retryAfter===1);
 assert.equal(f.rows.length,0);
 assert.equal((await run(f)).state,"draft");
 const g=intakeFixture();await Promise.allSettled([run(g),run(g)]);assert.equal(g.rows.length,1);
});
test("shared importer locks uncertain creation and reconciles committed response loss",async()=>{
 const f=intakeFixture();f.failCreate();
 await assert.rejects(run(f),e=>e.status===409);
 await assert.rejects(run(f),e=>e.status===409);
 const g=intakeFixture();g.ambiguousCreate();
 await assert.rejects(run(g),e=>e.status===409);
 assert.equal((await run(g)).state,"duplicate");assert.equal(g.rows.length,1);
});
test("shared decoder rejects truncated, oversized, unsupported and unsafe filename input",async()=>{
 assert.equal((await inspectPhoto(photo,"night.jpg")).type,"image/jpeg");
 for(const [bytes,name] of [[photo.subarray(0,30),"bad.jpg"],[Buffer.alloc(TRANSFER_LIMIT+1),"big.jpg"],[Buffer.from("GIF89a"),"fake.png"],[photo,"../night.jpg"]])
   await assert.rejects(inspectPhoto(bytes,name));
});

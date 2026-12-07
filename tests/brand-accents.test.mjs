import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {renderPage} from "../render.mjs";
import fixture from "./fixture.json" with {type:"json"};
const render=path=>renderPage(path,fixture.content,"test");
const plain=html=>html.replace(/<[^>]*>/g,"");
test("approved headlines have no terminal decoration and Home matches its indexes",()=>{
 const expected={events:"See you there",artists:"Meet our artists",posts:"See what\u2019s new",gallery:"Relive the moment",contact:"Get in touch"};
 for(const [route,text] of Object.entries(expected)){
  const h1=render('/'+route+'/').match(/<h1>(.*?)<\/h1>/)[1];
  assert.equal(h1,text);
 }
 const home=render('/');const heads=[...home.matchAll(/<h2>(.*?)<\/h2>/g)].slice(0,3).map(m=>m[1]);
 for(const [i,route] of ["events","artists","posts"].entries())assert.equal(heads[i],expected[route]);
 assert.doesNotMatch(home,/headline-tail|headline-accent/);
 assert.ok(home.includes('Take the<br><em>long way.</em>'));
 for(const kind of ["events","artists","posts"]){const item=fixture.content[kind][0];assert.equal(render('/'+kind+'/'+item.slug+'/').match(/<h1>(.*?)<\/h1>/)[1],item.name);}
});
test("light accents reuse the original Posts hover color with readable contrast and focus parity",async()=>{
 const css=await readFile('styles.css','utf8');
 assert.match(css,/--orange-on-light: #95401a;/);
 assert.match(css,/--orange: #ff884c;/);
 assert.match(css,/\.paper \{\s*--accent: var\(--orange-on-light\)/);
 assert.match(css,/\.kicker:before \{[^}]*color: inherit;/);
 assert.doesNotMatch(css,/headline-tail|headline-accent/);
 assert.match(css,/\.rule-link:is\(:hover, :focus-visible\) \{\s*color: var\(--accent\)/);
 assert.doesNotMatch(css,/#bd592d|#bf5126|#a74b23/);
 const luminance=hex=>hex.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
 assert.ok((luminance('f3ebd7')+.05)/(luminance('95401a')+.05)>4.5);
 assert.ok((luminance('ff884c')+.05)/(luminance('17382b')+.05)>4.5);
});

test("light individual labels use ink while the graphic and homepage section labels retain orange",async()=>{
 const css=await readFile('styles.css','utf8');
 assert.match(css,/\.paper \.kicker \{\s*color: var\(--ink\)/);
 assert.match(css,/\.paper \.kicker:before \{\s*color: var\(--accent\)/);
 assert.match(css,/\.shows > \.wrap > \.kicker,\s*\.home-posts > \.wrap > \.kicker \{\s*color: var\(--accent\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {openFixture} from "../src/fixture-page.mjs";

const id="wa-0123456789abcdef01234567";
test("shared fixture serves exact private test page and initializes every required event witness",async()=>{
 const f=await openFixture(id);
 try{
  const r=await fetch(f.url);
  assert.equal(r.status,200);
  assert.equal(r.headers.get("cache-control"),"no-store");
  assert.match(r.headers.get("content-security-policy"),/default-src 'none'/);
  const markup=await r.text(),script=markup.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert(markup.includes(f.title)&&markup.includes(id)&&script);
  const dataset={},listeners=new Map(),button={},field={value:"synthetic"},result={textContent:"Waiting"};
  const document={body:{dataset},addEventListener:(name,fn)=>listeners.set(name,fn),
   querySelector:selector=>({"#go":button,"#field":field,"#result":result})[selector]};
  vm.runInNewContext(script,{document},{timeout:500});
  for(const k of ["downs","ups","rawClicks","moves","clicks","wheels"])assert.equal(dataset[k],0,k);
  for(const name of ["pointerdown","pointerup","click","wheel","pointermove"]){
   assert.equal(typeof listeners.get(name),"function");listeners.get(name)({isTrusted:false,clientX:30,clientY:40});
  }
  button.onclick({isTrusted:false});
  assert.equal(result.textContent,"Waiting");
  for(const k of ["downs","ups","rawClicks","moves","clicks","wheels"])assert.equal(dataset[k],0,k);
  for(const name of ["pointerdown","pointerup","click","wheel","pointermove"])listeners.get(name)({isTrusted:true,clientX:30,clientY:40});
  button.onclick({isTrusted:true});
  for(const k of ["downs","ups","rawClicks","moves","clicks","wheels"])assert.equal(dataset[k],1,k);
  assert.equal(dataset.pointerX,30);assert.equal(dataset.pointerY,40);
  assert.equal(result.textContent,"synthetic");
  assert.equal((await fetch(f.url,{method:"POST",body:"not a form submission"})).status,404);
  assert.equal((await fetch(new URL("/wrong",f.url))).status,404);
 }finally{assert.equal(await f.close(),true)}
 await assert.rejects(fetch(f.url,{signal:AbortSignal.timeout(1000)}));
});
test("fixture CLI reuses the shared page and closes the shared fixture",()=>{
 const source=fs.readFileSync(new URL("../src/fixture.mjs",import.meta.url),"utf8");
 assert.match(source,/import \{openFixture\} from "\.\/fixture-page\.mjs";/);
 assert.match(source,/if\(!request\)fixture=await openFixture\(id\);/);
 assert.match(source,/url:request\?request\.url:fixture\.url/);
 assert.match(source,/output\.fixtureServerClosed=fixture\?await fixture\.close\(\):true/);
 assert.doesNotMatch(source,/http\.createServer|const markup=|document\.body\.dataset/);
});


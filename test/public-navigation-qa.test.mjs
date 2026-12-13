import test from "node:test";import assert from "node:assert/strict";
import {verifyPublicLink,runPublicNavigationQA} from "../src/public-navigation-qa.mjs";import {BROWSE_VERSION} from "../src/controller.mjs";
const anchor={href:"https://www.iana.org/domains",name:"Domains",safe:true,visible:true,selector:"body > div:nth-child(1) > a:nth-child(2)"};
test("public navigation link must be unique, same approved exact URL and a plain anchor",()=>{
 assert.equal(verifyPublicLink([anchor]),anchor.selector);
 for(const a of [[],[anchor,anchor],[{...anchor,safe:false}],[{...anchor,href:"https://evil.example/domains"}],[{...anchor,selector:"a, button"}]])assert.throws(()=>verifyPublicLink(a),/PUBLIC_LINK_/);
});
test("public interaction refuses missing disposable network guard before any action",async()=>{
 let calls=0;await assert.rejects(runPublicNavigationQA({call:async()=>{calls++},browserId:"x",relay:{}}),/DISPOSABLE_READ_NETWORK_REQUIRED/);assert.equal(calls,0);
});

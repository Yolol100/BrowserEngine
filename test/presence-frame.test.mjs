import test from "node:test";import assert from "node:assert/strict";
import {assertPresenceGeometry,makePresenceFrame} from "../src/presence-frame.mjs";
const proof={pointerX:367,pointerY:171,width:1536,height:695,clientWidth:1521,clientHeight:695,dpr:1.25};
test("presence frame matches exact client viewport without scaling",()=>{
 assert.equal(assertPresenceGeometry(proof,proof,{width:1521,height:695}),true);
 assert.equal(assertPresenceGeometry(proof,proof,{width:1536,height:695}),true);
 for(const shot of [{width:1520,height:695},{width:1521,height:694}])assert.throws(()=>assertPresenceGeometry(proof,proof,shot),/PREVIEW_DOCUMENT_CHANGED/);
 assert.throws(()=>assertPresenceGeometry(proof,{...proof,pointerX:368},{width:1521,height:695}),/PREVIEW_DOCUMENT_CHANGED/);
 assert.throws(()=>makePresenceFrame({png:Buffer.from("not png"),width:1521,height:695,x:367,y:171,status:"RUN"}),/PNG_REQUIRED/);
});
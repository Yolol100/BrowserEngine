// Independent rendering witness, used ONLY by explicit local synthetic QA.
// Playwright is not part of the task motor.
import {createRequire} from "node:module";
export async function verifyPresenceFrame(frame){
 const pw=createRequire(import.meta.url)("C:/Webactueel/PlaywrightMCP-candidate-20261206/node_modules/playwright-core");
 const browser=await pw.chromium.launch({headless:true,channel:"chromium",chromiumSandbox:true,timeout:20000});
 try{
  const page=await browser.newPage({viewport:{width:frame.width,height:frame.height+44}});
  await page.setContent(frame.html,{waitUntil:"load",timeout:10000});
  const witness=await page.evaluate(()=>{
   const p=document.querySelector("#page"),c=document.querySelector("#cursor"),f=document.querySelector("#frame"),s=document.querySelector("#status"),pr=f.getBoundingClientRect(),cr=c.getBoundingClientRect();
   return {imageLoaded:p.complete&&p.naturalWidth>0,width:p.naturalWidth,height:p.naturalHeight,x:cr.x-pr.x,y:cr.y-pr.y,nonBlocking:getComputedStyle(c).pointerEvents==="none",glow:getComputedStyle(c).filter.includes("drop-shadow"),status:s.textContent};
  });
  if(!witness.imageLoaded||witness.width!==frame.width||witness.height!==frame.height||Math.abs(witness.x-frame.x)>1||Math.abs(witness.y-frame.y)>1||!witness.nonBlocking||!witness.glow||!witness.status.includes(frame.status))throw Error("VISUAL_FRAME_UNVERIFIED");
  const shot=await page.screenshot({type:"png"});if(shot.length<1000||shot.readUInt32BE(16)!==frame.width||shot.readUInt32BE(20)!==frame.height+44)throw Error("VISUAL_RENDER_UNVERIFIED");
  return {actualNativeScreenshot:true,rendered:true,aligned:true,nonBlocking:true,glow:true,status:frame.status,width:frame.width,height:frame.height,renderedBytes:shot.length};
 }finally{await browser.close()}
}

// Independent, disposable rendering witness. Browse alone controls the task tab.
import {createRequire} from "node:module";
import {createLivePresence} from "../src/live-presence.mjs";
const check=(v,c)=>{if(!v)throw Error(c)};
export async function openLivePresenceWitness(){
 const stream=await createLivePresence();
 let browser,page,frames=0,paused=0,resumed=0,previous,closing,changedPixels=0;
 const pw=createRequire(import.meta.url)("C:/Webactueel/PlaywrightMCP-candidate-20261206/node_modules/playwright-core");
 return {
  async publish(p){
   const expected=stream.publish(p);
   if(!page){
    browser=await pw.chromium.launch({headless:true,channel:"chromium",chromiumSandbox:true,timeout:20000});
    page=await browser.newPage({viewport:{width:p.width,height:p.height+44}});
    await page.goto(stream.url,{waitUntil:"domcontentloaded",timeout:10000});
   }
   await page.waitForFunction(seq=>Number(document.body.dataset.sequence)===seq,expected.seq,{timeout:10000});
   const actual=await page.evaluate(()=>{
    const img=document.querySelector("#page"),cursor=document.querySelector("#cursor"),frame=document.querySelector("#frame"),pr=frame.getBoundingClientRect(),cr=cursor.getBoundingClientRect();
    return {seq:Number(document.body.dataset.sequence),status:document.body.dataset.status,width:img.naturalWidth,height:img.naturalHeight,x:cr.x-pr.x,y:cr.y-pr.y,nonBlocking:getComputedStyle(cursor).pointerEvents==="none",glow:getComputedStyle(cursor).filter.includes("drop-shadow"),imageLoaded:img.complete&&img.naturalWidth>0};
   });
   check(actual.seq===expected.seq&&actual.status===expected.status&&actual.width===expected.width&&actual.height===expected.height&&Math.abs(actual.x-expected.x)<1&&Math.abs(actual.y-expected.y)<1&&actual.nonBlocking&&actual.glow&&actual.imageLoaded,"LIVE_PRESENCE_RENDER_UNVERIFIED");
   const image=p.png.toString("base64");if(previous?.image&&previous.image!==image)changedPixels++;
   if(expected.status==="PAUSED")paused++;if(previous?.status==="PAUSED"&&expected.status==="RUN")resumed++;
   previous={image,status:expected.status};frames++;
   return {frames,paused,resumed,changedPixels,rendered:true,aligned:true,nonBlocking:true,glow:true};
  },
  close(){return closing??=(async()=>{previous=undefined;let a=true,b=true;try{if(browser)await browser.close()}catch{a=false}try{b=await stream.close()}catch{b=false}return a&&b})()}
 };
}

// A task-only preview frame: real viewport pixels and a trusted pointer witness.
// This is separate from the live website; it never injects into customer pages.
const check=(v,c)=>{if(!v)throw Error(c)};
export function makePresenceFrame({png,width,height,x,y,status}){
 check(Buffer.isBuffer(png)&&png.length>=33&&png.length<=2000000&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&png.toString("ascii",12,16)==="IHDR","PNG_REQUIRED");
 check(Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>=200&&width<=3000&&height>=100&&height<=2000&&png.readUInt32BE(16)===width&&png.readUInt32BE(20)===height,"FRAME_DIMENSIONS_CHANGED");
 check(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<width&&y>=0&&y<height&&["RUN","PAUSED","WAITING"].includes(status),"PRESENCE_SCOPE");
 const html='<!doctype html><html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>html,body{margin:0;font:14px system-ui;background:#101318;color:white}#status{height:44px;box-sizing:border-box;display:flex;align-items:center;padding:0 16px;gap:8px}#status:before{content:"";width:9px;height:9px;border-radius:50%;background:#71d69b}#frame{position:relative;width:'+width+'px;height:'+height+'px;overflow:hidden}#page{display:block;width:100%;height:100%}#cursor{pointer-events:none;position:absolute;left:'+x+'px;top:'+y+'px;width:26px;height:34px;filter:drop-shadow(0 0 7px #5daaff);z-index:2}#cursor:before{content:"";position:absolute;left:-14px;top:-14px;width:35px;height:35px;border-radius:50%;background:rgba(78,150,255,.30)}#cursor svg{position:relative;display:block}</style><body><div id="status" role="status">Browse · '+status+' · eigen testtab</div><div id="frame"><img id="page" alt="Eigen Browse testtab" src="data:image/png;base64,'+png.toString("base64")+'"><div id="cursor" aria-hidden="true"><svg viewBox="0 0 26 34" width="26" height="34"><path d="M2 2 L22 20 L13 20 L17 29 L12 32 L8 23 L2 29 Z" fill="#101318" stroke="white" stroke-width="1.8" stroke-linejoin="round"/></svg></div></div></body></html>';
 return Object.freeze({html,width,height,x,y,status});
}

export function assertPresenceGeometry(before,after,shot){
 const keys=["pointerX","pointerY","width","height","clientWidth","clientHeight","dpr"];
 check(keys.every(k=>Number.isFinite(before[k])&&before[k]===after[k]),"PREVIEW_DOCUMENT_CHANGED");
 // Browse viewport screenshot excludes the actual scrollbar area. Accept exact
 // inner or client viewport dimensions, never scale a mismatched frame.
 const inner=shot.width===after.width&&shot.height===after.height,client=shot.width===after.clientWidth&&shot.height===after.clientHeight;
 check((inner||client)&&after.clientWidth<=after.width&&after.clientHeight<=after.height&&after.pointerX>=0&&after.pointerX<shot.width&&after.pointerY>=0&&after.pointerY<shot.height,"PREVIEW_DOCUMENT_CHANGED");
 return true;
}
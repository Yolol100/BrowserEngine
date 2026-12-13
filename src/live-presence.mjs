// Short-lived, task-only loopback live preview. No recording, external endpoint or browser-control input.
import http from "node:http";
import {randomBytes} from "node:crypto";
import {makePresenceFrame} from "./presence-frame.mjs";
const check=(v,c)=>{if(!v)throw Error(c)};
const script='(()=>{let latest=0;const img=document.getElementById("page"),cursor=document.getElementById("cursor"),frame=document.getElementById("frame"),status=document.getElementById("status");const source=new EventSource(location.pathname+"/events");source.onmessage=async e=>{const p=JSON.parse(e.data);if(!Number.isSafeInteger(p.seq)||p.seq<=latest)return;latest=p.seq;img.src=p.src;try{await img.decode()}catch{return}if(p.seq!==latest)return;frame.style.width=p.width+"px";frame.style.height=p.height+"px";cursor.style.left=p.x+"px";cursor.style.top=p.y+"px";status.textContent="Browse · "+p.status+" · eigen testtab";document.body.dataset.sequence=String(p.seq);document.body.dataset.status=p.status};})();';
export async function createLivePresence(){
 const key=randomBytes(24).toString("hex"),nonce=randomBytes(16).toString("hex"),route="/"+key;
 let latest,first,subscriber,closed=false,closing,seq=0,delivered=0,blocked=false,port;
 const sockets=new Set();
 function send(){
  if(!subscriber||subscriber.destroyed||blocked||!latest)return;
  const accepted=subscriber.write("data: "+JSON.stringify(latest)+"\n\n");
  delivered++;if(!accepted){blocked=true;subscriber.once("drain",()=>{blocked=false;if(latest&&latest.seq>lastSent)send()})}lastSent=latest.seq;
 }
 let lastSent=0;
 const server=http.createServer((req,res)=>{
  const valid=!closed&&req.socket.remoteAddress==="127.0.0.1"&&req.headers.host==="127.0.0.1:"+port&&req.method==="GET"&&(!req.headers.origin||req.headers.origin==="http://127.0.0.1:"+port);
  res.setHeader("Cache-Control","no-store");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");
  if(!valid||!first){res.writeHead(404).end();return}
  if(req.url===route){
   const html=first.html.replace("style-src 'unsafe-inline'","style-src 'unsafe-inline'; connect-src 'self'; script-src 'nonce-"+nonce+"'").replace("</body>",'<script nonce="'+nonce+'">'+script+'</script></body>');
   res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","X-Frame-Options":"DENY"}).end(html);return
  }
  if(req.url===route+"/events"&&!subscriber){
   subscriber=res;res.writeHead(200,{"Content-Type":"text/event-stream","Connection":"keep-alive","X-Accel-Buffering":"no"});
   res.on("close",()=>{if(subscriber===res){subscriber=undefined;blocked=false;lastSent=0}});
   send();return
  }
  res.writeHead(404).end();
 });
 server.on("connection",s=>{sockets.add(s);s.once("close",()=>sockets.delete(s))});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});port=server.address().port;
 return {
  url:"http://127.0.0.1:"+port+route,
  publish(p){
   check(!closed&&seq<40,"LIVE_PRESENCE_LIMIT");
   const frame=makePresenceFrame(p);first??=frame;
   latest={seq:++seq,src:"data:image/png;base64,"+p.png.toString("base64"),width:p.width,height:p.height,x:p.x,y:p.y,status:p.status};send();
   return {seq,width:p.width,height:p.height,x:p.x,y:p.y,status:p.status};
  },
  stats:()=>({frames:seq,delivered,loopbackOnly:server.address()?.address==="127.0.0.1"}),
  close(){return closing??=(async()=>{closed=true;latest=first=undefined;if(subscriber)subscriber.end();for(const s of sockets)s.destroy();await new Promise(resolve=>server.close(resolve));return !server.listening})()}
 };
}

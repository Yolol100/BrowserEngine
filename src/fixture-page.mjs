import http from "node:http";
// No real form submission or network dependency. Each document carries a unique witness.
export async function openFixture(id){
 if(!/^wa-[a-f0-9]{24}$/.test(id))throw Error("FIXTURE_IDENTITY");
 const title="WA Browse QA "+id;
 const markup='<!doctype html><meta charset="utf-8"><title>'+title+'</title><style>body{font:18px system-ui;min-height:3200px}input,button{padding:12px;margin:8px}</style><h1>'+title+'</h1><p id="wa-marker">'+id+'</p><label>Fixture input<input id="field"></label><button id="go">Fixture click</button><p id="result">Waiting</p><script>document.body.dataset.moves=0;document.body.dataset.clicks=0;document.body.dataset.wheels=0;document.addEventListener("wheel",e=>{if(e.isTrusted)document.body.dataset.wheels=Number(document.body.dataset.wheels)+1});document.addEventListener("pointermove",e=>{if(e.isTrusted)document.body.dataset.moves=Number(document.body.dataset.moves)+1});document.querySelector("#go").onclick=e=>{if(e.isTrusted){document.body.dataset.clicks=Number(document.body.dataset.clicks)+1;document.querySelector("#result").textContent=document.querySelector("#field").value}}</script>';
 const server=http.createServer((req,res)=>{if(req.method!=="GET"||req.url!=="/qa/"+id){res.writeHead(404).end();return}res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"}).end(markup)});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});
 return {title,url:"http://127.0.0.1:"+server.address().port+"/qa/"+id,close:async()=>{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});return !server.listening}};
}

import {preflight,launchOptions} from './policy.mjs';
const gate=preflight();
if(gate!=='PASS'){console.log(JSON.stringify({version:'0.1.0',status:'BLOCKED',reason:gate,pass:false}));process.exit(2);}
import {fileCheck,fixtureAllowed,fixture} from './checks.mjs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const result={version:'0.1.0',engine:'chromium',sandbox_assurance:'UNVERIFIED',production_go:false,node:process.versions.node,checks:{},runtime_ms:0,node_rss_bytes:0,scope:'synthetic-only'};const start=performance.now();let browser;
const check=async(name,fn)=>{try{result.checks[name]=await fn()?'PASS':'FAIL'}catch(e){result.checks[name]='FAIL';result.failure_stage??=name;console.error(name, String(e.message).split('\n').filter(line=>!line.includes('<launching>')).slice(-12).join('\n').slice(-2000));}};
await check('file_write_read_delete',fileCheck);
try{
 const pw=await import('playwright');result.checks.playwright='PASS';
 browser=await pw.chromium.launch(launchOptions());result.checks.browser_launch='PASS';
 const a=await browser.newContext({serviceWorkers:'block',viewport:{width:800,height:600},acceptDownloads:false});
 const b=await browser.newContext({serviceWorkers:'block',viewport:{width:800,height:600},acceptDownloads:false});
 for(const c of [a,b]){c.setDefaultTimeout(5000);await c.route('**/*',r=>fixtureAllowed(r.request().url())?r.fulfill({status:200,contentType:'text/html',body:fixture}):r.abort('blockedbyclient'));}
 const p=await a.newPage(); const q=await b.newPage();
 await check('navigation',async()=>{await p.goto('https://browserengine.invalid/',{timeout:5000});await q.goto('https://browserengine.invalid/',{timeout:5000});return await p.title()==='BrowserEngine canary'});
 await check('form',async()=>{await p.getByLabel('Name').fill('Synthetic example');await p.getByRole('button',{name:'Test'}).click();return await p.locator('#result').textContent()==='Synthetic example'});
 await check('session_isolation',async()=>await p.evaluate(()=>localStorage.getItem('canary'))==='yes'&&await q.evaluate(()=>localStorage.getItem('canary'))===null);
 await check('network_block',async()=>{try{await q.goto('https://blocked.invalid/',{timeout:5000});return false}catch{return true}});
 await check('screenshot',async()=>{const png=await p.screenshot({timeout:5000});result.screenshot_sha256=createHash('sha256').update(png).digest('hex');return png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))});
 await a.close();await b.close();
}catch(e){result.checks.browser_launch??='FAIL';result.failure_stage??='playwright_or_chromium';console.error(String(e.message).split('\n').filter(line=>!line.includes('<launching>')).slice(-20).join('\n').slice(-3000));}finally{if(browser)await browser.close();}
for(const k of ['playwright','browser_launch','navigation','form','session_isolation','network_block','screenshot'])result.checks[k]??='NOT_RUN';
result.runtime_ms=Math.round(performance.now()-start);result.node_rss_bytes=process.memoryUsage().rss;result.functional_pass=Object.values(result.checks).every(x=>x==='PASS');result.pass=false; // Functional success is not production or sandbox assurance.
console.log(JSON.stringify(result));process.exitCode=result.functional_pass?0:1;

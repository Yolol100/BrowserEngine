import {selectEngine,launchOptions,VERSION,CHECKS,functionalPass} from './policy.mjs';
import {diagnose} from './diagnose.mjs';
import {fileCheck,fixtureAllowed,fixture,FIXTURE_URL,BLOCKED_URL,blockVerified} from './checks.mjs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const engine=selectEngine(process.argv.slice(2));
const diagnostic=diagnose(engine);
if(diagnostic.status!=='PREFLIGHT_PASS'){console.log(JSON.stringify({...diagnostic,functional_pass:false,checks:Object.fromEntries(CHECKS.map(k=>[k,'NOT_RUN']))}));process.exit(2);}
const result={version:VERSION,engine,namespace_probe:diagnostic.namespace_probe,sandbox_assurance:'UNVERIFIED',production_go:false,node:process.versions.node,checks:Object.fromEntries(CHECKS.map(k=>[k,'NOT_RUN'])),scope:'synthetic-only'};
const start=performance.now();let browser;
function fail(name,error){result.checks[name]='FAIL';result.failure_stage??=name;if(error)console.error(name,String(error.message??error).split('\n').filter(line=>!line.includes('<launching>')).slice(-12).join('\n').slice(-2000));}
async function check(name,fn){try{if(await fn()){result.checks[name]='PASS';return true;}fail(name);}catch(e){fail(name,e);}return false;}
await check('file_write_read_delete',fileCheck);
let stage='playwright';
try{
 const pw=await import('playwright');result.checks[stage]='PASS';
 stage='browser_launch';browser=await pw[engine].launch(launchOptions(engine));result.checks[stage]='PASS';
 stage='context_setup';
 const opts={serviceWorkers:'block',viewport:{width:800,height:600},acceptDownloads:false};
 const a=await browser.newContext(opts),b=await browser.newContext(opts);
 let blockedAttempt;
 for(const c of [a,b]){c.setDefaultTimeout(5000);await c.route('**/*',async r=>{const url=r.request().url();if(fixtureAllowed(url)){await r.fulfill({status:200,contentType:'text/html',body:fixture});}else{const abort=r.abort('blockedbyclient');if(c===b&&url===BLOCKED_URL)blockedAttempt=abort.then(()=>true,()=>false);await abort;}});}
 const p=await a.newPage(),q=await b.newPage();result.checks[stage]='PASS';
 const navigated=await check('navigation',async()=>{await p.goto(FIXTURE_URL,{timeout:5000});await q.goto(FIXTURE_URL,{timeout:5000});return await p.title()==='BrowserEngine canary'&&await q.title()==='BrowserEngine canary';});
 if(navigated){const formed=await check('form',async()=>{await p.getByLabel('Name').fill('Synthetic example');await p.getByRole('button',{name:'Test'}).click();return await p.locator('#result').textContent()==='Synthetic example';});
 if(formed)await check('session_isolation',async()=>await p.evaluate(()=>localStorage.getItem('canary'))==='yes'&&await q.evaluate(()=>localStorage.getItem('canary'))===null);
 await check('screenshot',async()=>{const png=await p.screenshot({timeout:5000});result.screenshot_sha256=createHash('sha256').update(png).digest('hex');return png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));});}
 await check('network_block',async()=>{let failed=false;try{await q.goto(BLOCKED_URL,{timeout:5000});}catch{failed=true;}return blockVerified(failed,blockedAttempt?await blockedAttempt:false);});
}catch(e){fail(stage,e);}finally{if(browser)await check('cleanup',async()=>{await browser.close();return !browser.isConnected();});}
result.runtime_ms=Math.round(performance.now()-start);result.node_rss_bytes=process.memoryUsage().rss;result.functional_pass=functionalPass(result.checks);
result.status=result.functional_pass?'FUNCTIONAL_PASS':'FAIL';console.log(JSON.stringify(result));process.exitCode=result.functional_pass?0:1;
